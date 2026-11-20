import { readFileSync } from "node:fs";
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { dirname, isAbsolute, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { randomUUID } from "node:crypto";
import { CLASSROOM_RESET_VERSION, migrateClassroomTestData } from "./classroom-migration.mjs";
import { captureSchoolResult, backfillSchoolResults, processSchoolResults } from "./school-results.mjs";
import { schoolClassroomOperation, teacherSchoolClassOperation, newClassCode } from "./school-classrooms.mjs";
import { createOfflineExamPackages } from "./offline-exam-packages.mjs";

const currentDirectory = dirname(fileURLToPath(import.meta.url));
const configuredStorePath = String(process.env.CLASSROOM_STORE_PATH ?? "").trim();
const storePath = configuredStorePath
  ? isAbsolute(configuredStorePath)
    ? configuredStorePath
    : resolve(currentDirectory, configuredStorePath)
  : join(currentDirectory, "data", "classroom-store.json");
const dataDirectory = dirname(storePath);
const temporaryStorePath = `${storePath}.tmp`;

const defaultStore = {
  profiles: {},
  profileIdentities: {},
  classrooms: {},
  memberships: {},
  activities: {},
  submissions: {},
  activitySecurityEvents: {},
  lessonNotes: {},
  chatMessages: {},
  schoolResults: {},
  schoolReports: {},
};

let storeCache = null;
let writeQueue = Promise.resolve();
let mutationQueue = Promise.resolve();

function persistentMountDetected() {
  if (process.platform !== "linux" || !storePath.startsWith("/var/data/")) return null;
  try {
    return readFileSync("/proc/self/mountinfo", "utf8")
      .split("\n")
      .some((line) => line.split(" ")[4] === "/var/data");
  } catch {
    return null;
  }
}

function cloneValue(value) {
  return JSON.parse(JSON.stringify(value));
}

async function ensureStore() {
  await mkdir(dataDirectory, { recursive: true });

  if (storeCache) {
    return storeCache;
  }

  try {
    const raw = await readFile(storePath, "utf8");
    storeCache = {
      ...defaultStore,
      ...JSON.parse(raw),
    };
  } catch (error) {
    // A read/parse failure must not erase records or the ownership registry.
    if (error.code !== "ENOENT") throw error;
    storeCache = cloneValue(defaultStore);
    await writeFile(storePath, JSON.stringify(storeCache, null, 2), "utf8");
  }

  return storeCache;
}

async function persistStore(store) {
  writeQueue = writeQueue.catch(() => undefined).then(async () => {
    await writeFile(temporaryStorePath, JSON.stringify(store, null, 2), "utf8");
    await rename(temporaryStorePath, storePath);
  });
  await writeQueue;
}

export function getClassroomStoreDiagnostics() {
  return {
    configured: Boolean(configuredStorePath),
    persistentPathExpected: storePath.startsWith("/var/data/"),
    persistentMountDetected: persistentMountDetected(),
    identityResetCompleted: Boolean(storeCache?.migrations?.[CLASSROOM_RESET_VERSION]?.completedAt),
  };
}

export async function initializeClassroomStore() {
  const result = await migrateClassroomTestData({
    mode: String(process.env.QUIKS_CLASSROOM_MIGRATION ?? "").trim(),
    classroomPath: configuredStorePath,
    schoolPath: String(process.env.SCHOOL_STORE_PATH ?? "").trim(),
    emptyStore: defaultStore,
  });
  await ensureStore();
  return result;
}

async function mutateStore(mutator) {
  const operation = mutationQueue.catch(() => undefined).then(async () => {
    const store = cloneValue(await ensureStore());
    const result = await mutator(store);
    await persistStore(store);
    storeCache = store;
    return result;
  });
  mutationQueue = operation;
  return operation;
}

function denyAccess(message, statusCode = 403) {
  throw Object.assign(new Error(message), { statusCode });
}

function sameSchool(classroom, profile) {
  return (classroom.schoolId ?? null) === (profile.schoolId ?? null);
}

// Called only after token verification and authoritative actor resolution.
// Existing unbound IDs require an operator-verified migration; knowing an ID
// or copying it into one's own Firestore document must never claim old records.
export async function authorizeClassroomRequest(path, body, actor, actorKey) {
  return mutateStore(async (store) => {
    const variant = body.appVariant;
    const binding = actor.schoolMembershipId
      ? `school:${actor.schoolMembershipId}` : actor.principalId;
    const existingIdentity = store.profileIdentities[actor.id];
    const quiksId = String(actor.quiksId).trim().toUpperCase();
    if (Object.values(store.profiles).some((p) => p.profileId !== actor.id && p.appVariant === variant && p.quiksId === quiksId)
      || Object.values(store.memberships).some((m) => m.profileId !== actor.id && m.quiksId === quiksId && store.classrooms[m.classId]?.appVariant === variant)) {
      denyAccess("This Quiks ID is already associated with another classroom profile.");
    }
    if (existingIdentity && (existingIdentity.owner !== binding || existingIdentity.appVariant !== variant)) {
      denyAccess("This classroom profile belongs to a different account or app variant.");
    }
    if (!existingIdentity && store.profiles[actor.id]) {
      const mappingPath = process.env.QUIKS_CLASSROOM_IDENTITY_MAP_PATH;
      const mappings = mappingPath ? JSON.parse(await readFile(mappingPath, "utf8")) : {};
      const entry = Object.hasOwn(mappings, actor.id) ? mappings[actor.id] : null;
      if (!entry || entry.owner !== binding || entry.appVariant !== variant) {
        denyAccess("This existing classroom profile needs a verified ownership migration. Contact Quiks support; its records have not been deleted.", 409);
      }
    }
    const targets = [];
    if (body.classId) targets.push(store.classrooms[body.classId]);
    const claiming = path === "/classroom/classes/claim";
    if (body.classCode) targets.push(Object.values(store.classrooms).find((c) => (claiming ? c.teacherAccessCode : c.classCode) === String(body.classCode).trim().toUpperCase() && c.appVariant === variant));
    let activity;
    if (body.activityId) {
      activity = store.activities[body.activityId];
      targets.push(store.classrooms[activity?.classId]);
    }
    const requestedNoteIds = Array.isArray(body.noteIds) && body.noteIds.length
      ? body.noteIds
      : body.noteId
        ? [body.noteId]
        : [];
    const normalizedNoteIds = [...new Set(requestedNoteIds.map((value) => String(value).trim()).filter(Boolean))];
    if (normalizedNoteIds.length > 10) denyAccess("Select no more than 10 lesson notes for one activity.", 400);
    for (const noteId of normalizedNoteIds) {
      targets.push(store.classrooms[store.lessonNotes[noteId]?.classId]);
    }
    if (body.membershipId) targets.push(store.classrooms[store.memberships[body.membershipId]?.classId]);
    if (targets.some((c) => !c)) denyAccess("Classroom resource not found.", 404);
    if (new Set(targets.map((c) => c.id)).size > 1) denyAccess("The requested classroom resources do not belong to the same class.");
    const classroom = targets[0];
    if (classroom) {
      if (classroom.appVariant !== variant || !sameSchool(classroom, actor)) denyAccess("This class is outside your school or app variant.");
      if (classroom.teacherProfileId === actor.id && actor.role !== "teacher") denyAccess("Your current school role cannot manage this class.");
      const joining = path.endsWith("/classes/join") || path.endsWith("/invite-link/accept");
      const responding = path.endsWith("/membership/respond");
      if (actorKey === "teacherProfile") {
        if (claiming) {
          if (actor.role !== "teacher" || !actor.schoolMembershipId || classroom.assignedTeacherMembershipId !== actor.schoolMembershipId || (classroom.teacherProfileId && classroom.teacherProfileId !== actor.id)) denyAccess("This class is assigned to another teacher.");
        } else if (actor.role !== "teacher" || classroom.teacherProfileId !== actor.id) denyAccess("Only the class teacher can manage this class.");
      } else if (responding) {
        const member = store.memberships[body.membershipId];
        if (classroom.teacherProfileId !== actor.id && member?.profileId !== actor.id) denyAccess("This membership request belongs to another user.");
      } else if (!joining && classroom.teacherProfileId !== actor.id && !getActiveMembership(store, classroom.id, actor.id)) {
        denyAccess("This profile is not an active member of the class.");
      }
      if (joining && !classroom.teacherProfileId) denyAccess("The assigned teacher must open this class before students can join.", 409);
    }
    const listRoutes = new Set(["/classroom/profile/upsert", "/classroom/classes/list", "/classroom/assignments/list", "/classroom/classes/create"]);
    if (!classroom && !listRoutes.has(path)) denyAccess("A classroom resource is required.", 400);
    if (body.studentQuiksId) {
      const target = Object.values(store.profiles).find((p) => p.quiksId === String(body.studentQuiksId).trim().toUpperCase() && p.appVariant === variant);
      if (!target || !store.profileIdentities[target.profileId] || !sameSchool(target, actor)) denyAccess("Student profile not found in this school or app variant.", 404);
    }
    store.profileIdentities[actor.id] = { owner: binding, appVariant: variant };
    return { assessmentMode: activity?.assessmentMode };
  });
}

// A successful classroom profile sync binds a personal profile to a verified
// Firebase principal in the server-side store. Use that binding as an
// authoritative fallback when the account's Firestore profile write is still
// propagating or Firestore is temporarily unavailable. School profiles never
// use this path; their identity continues to come from school membership.
export async function resolveBoundClassroomProfile(profileId, principalId, appVariant) {
  const store = await ensureStore();
  const identity = store.profileIdentities[profileId];
  const profile = store.profiles[profileId];
  if (
    !identity ||
    !profile ||
    identity.owner !== principalId ||
    identity.appVariant !== appVariant ||
    profile.appVariant !== appVariant ||
    profile.schoolMembershipId
  ) {
    return null;
  }
  return cloneValue(profile);
}

function normalizeRole(role) {
  return role === "teacher" ? "teacher" : "student";
}

function normalizeProfileRecord(profile, appVariant) {
  return {
    profileId: profile.id,
    quiksId: String(profile.quiksId ?? "").trim().toUpperCase(),
    name: profile.name,
    role: normalizeRole(profile.role),
    schoolId: profile.schoolId ?? null,
    schoolMembershipId: profile.schoolMembershipId ?? null,
    appVariant,
    updatedAt: Date.now(),
  };
}

function getClassStatus(activity) {
  const now = Date.now();
  if (now < activity.startAt) {
    return "scheduled";
  }

  if (now > activity.endAt) {
    return "closed";
  }

  return "open";
}

function getMembershipsForClass(store, classId) {
  return Object.values(store.memberships).filter((membership) => membership.classId === classId);
}

function getSortedMembershipsForClass(store, classId) {
  return getMembershipsForClass(store, classId).sort((left, right) => {
    const statusWeight = {
      active: 0,
      pending_teacher_approval: 1,
      pending_student_approval: 2,
    };
    const leftWeight = statusWeight[left.status] ?? 99;
    const rightWeight = statusWeight[right.status] ?? 99;
    if (leftWeight !== rightWeight) {
      return leftWeight - rightWeight;
    }
    return left.name.localeCompare(right.name);
  });
}

function getActiveMembership(store, classId, profileId) {
  return Object.values(store.memberships).find(
    (membership) => membership.classId === classId && membership.profileId === profileId && membership.status === "active"
  );
}

function findMembershipByQuiksId(store, classId, quiksId) {
  return Object.values(store.memberships).find(
    (membership) => membership.classId === classId && membership.quiksId === quiksId
  );
}

function buildClassroomSummary(store, classroom) {
  const memberships = getMembershipsForClass(store, classroom.id);
  return {
    classId: classroom.id,
    classCode: classroom.classCode ?? "",
    className: classroom.className,
    subjectId: classroom.subjectId ?? null,
    subjectName: classroom.subjectName ?? null,
    schoolId: classroom.schoolId ?? null,
    codePolicy: classroom.codePolicy ?? "shared",
    teacherProfileId: classroom.teacherProfileId,
    teacherName: classroom.teacherName,
    createdAt: classroom.createdAt,
    memberCount: memberships.filter((membership) => membership.status === "active").length,
    pendingTeacherApprovals: memberships.filter((membership) => membership.status === "pending_teacher_approval"),
    pendingStudentApprovals: memberships.filter((membership) => membership.status === "pending_student_approval"),
  };
}

function buildClassroomDetails(store, classroom) {
  return {
    classroom: buildClassroomSummary(store, classroom),
    members: getSortedMembershipsForClass(store, classroom.id),
  };
}

function ensureTeacherOwnsClass(classroom, teacherProfileId) {
  if (!classroom || classroom.teacherProfileId !== teacherProfileId) {
    throw new Error("Teacher is not allowed to manage this class.");
  }
}

function ensureProfileCanAccessClass(store, classroom, profileId) {
  if (!classroom) throw new Error("Class not found.");
  if (classroom.teacherProfileId === profileId || getActiveMembership(store, classroom.id, profileId)) return;
  throw new Error("This profile is not an active member of the class.");
}

function buildLessonNoteSummary(note) {
  const { attachmentDataBase64: _attachmentDataBase64, ...summary } = note;
  return summary;
}

function getSortedLessonNotes(store, classId) {
  return Object.values(store.lessonNotes)
    .filter((note) => note.classId === classId)
    .sort((left, right) => right.updatedAt - left.updatedAt)
    .map(buildLessonNoteSummary);
}

function getSortedChatMessages(store, classId) {
  return Object.values(store.chatMessages)
    .filter((message) => message.classId === classId)
    .sort((left, right) => left.createdAt - right.createdAt)
    .slice(-300);
}

function validateLessonNoteAttachment(attachment) {
  if (!attachment?.dataBase64) return;
  const allowedTypes = new Set([
    "application/pdf",
    "application/msword",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    "text/plain",
  ]);
  if (!allowedTypes.has(String(attachment.mimeType ?? ""))) throw new Error("Upload a PDF, Word, or text lesson-note file.");
  if (attachment.dataBase64.length > 7_500_000) throw new Error("The lesson-note attachment must be 5 MB or smaller.");
}

function normalizeLessonNoteIllustrations(value) {
  if (!Array.isArray(value)) return [];
  return value.slice(0, 3).map((illustration) => {
    const points = Array.isArray(illustration?.points)
      ? illustration.points.slice(0, 8).map((point) => String(point ?? "").trim()).filter(Boolean)
      : [];
    const normalized = {
      title: String(illustration?.title ?? "Lesson illustration").trim().slice(0, 200),
      caption: String(illustration?.caption ?? "").trim().slice(0, 1000),
      points,
    };
    const imageDataBase64 = typeof illustration?.imageDataBase64 === "string" ? illustration.imageDataBase64 : "";
    const allowedImageTypes = new Set(["image/png", "image/jpeg", "image/webp"]);
    if (imageDataBase64) {
      if (imageDataBase64.length > 10_000_000) throw new Error("A lesson-note illustration is too large.");
      const imageMimeType = allowedImageTypes.has(illustration.imageMimeType) ? illustration.imageMimeType : "image/png";
      Object.assign(normalized, {
        imageMimeType,
        imageDataBase64,
        imageAltText: String(illustration.imageAltText ?? normalized.title).trim().slice(0, 500),
        imageSource: illustration.imageSource === "uploaded" ? "uploaded" : "generated",
      });
    }
    return normalized;
  });
}

function cleanStoredLessonNoteText(value) {
  return String(value ?? "")
    .replace(/^\s{0,3}#{1,6}\s*/gm, "")
    .replace(/\*\*([^*]+)\*\*/g, "$1")
    .replace(/__([^_]+)__/g, "$1")
    .replace(/\*([^*\n]+)\*/g, "$1")
    .replace(/_([^_\n]+)_/g, "$1")
    .replace(/\[([^\]]+)\]\(([^)]+)\)/g, "$1")
    .replace(/^\s*[-*+]\s+/gm, "• ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function hashString(value) {
  let hash = 0;
  for (let index = 0; index < value.length; index += 1) {
    hash = (hash * 31 + value.charCodeAt(index)) >>> 0;
  }

  return hash;
}

function getOrderedQuestionsForStudent(activity, profileId) {
  let questions = [...activity.questions];
  if (activity.questionOrderMode === "shuffled") {
    // Questions that use the same passage, diagram or case study must remain
    // together. Shuffle those reference groups as units while standalone
    // questions remain independently shuffleable.
    const units = [];
    const referenceUnits = new Map();
    questions.forEach((question, index) => {
      const referenceId = String(question.referenceMaterialId ?? "").trim();
      if (!referenceId) {
        units.push({ key: `question:${question.id}:${index}`, questions: [question] });
        return;
      }
      let unit = referenceUnits.get(referenceId);
      if (!unit) {
        unit = { key: `reference:${referenceId}`, questions: [] };
        referenceUnits.set(referenceId, unit);
        units.push(unit);
      }
      unit.questions.push(question);
    });
    questions = units
      .map((unit) => ({
        ...unit,
        weight: hashString(`${activity.id}:${profileId}:${unit.key}`),
      }))
      .sort((left, right) => left.weight - right.weight)
      .flatMap((unit) => unit.questions);
  }
  if (!activity.randomizeOptions) return questions.map(buildStudentQuestion);
  return questions.map((question) => {
    if (getQuestionType(question) === "written") return buildStudentQuestion(question);
    const entries = question.options.map((option, index) => ({ option, index, weight: hashString(`${activity.id}:${profileId}:${question.id}:option:${index}`) }))
      .sort((left, right) => left.weight - right.weight);
    return buildStudentQuestion({ ...question, options: entries.map((entry) => entry.option) });
  });
}

function getQuestionType(question) {
  return question?.type === "written" ? "written" : "objective";
}

function getQuestionPoints(question) {
  const points = Number(question?.points ?? 1);
  return Number.isFinite(points) ? Math.max(1, Math.min(100, Math.round(points * 100) / 100)) : 1;
}

function getAssessmentFormat(questions) {
  const source = Array.isArray(questions) ? questions : [];
  const hasWritten = source.some((question) => getQuestionType(question) === "written");
  const hasObjective = source.some((question) => getQuestionType(question) === "objective");
  return hasWritten && hasObjective ? "mixed" : hasWritten ? "written" : "objective";
}

function normalizeQuestionImage(image) {
  if (!image) return undefined;
  const mimeType = String(image.mimeType ?? "");
  if (!["image/png", "image/jpeg", "image/webp"].includes(mimeType)) {
    throw Object.assign(new Error("Question images must be PNG, JPEG or WebP."), { statusCode: 400 });
  }
  const dataBase64 = String(image.dataBase64 ?? "").replace(/\s/g, "");
  if (!dataBase64 || !/^[A-Za-z0-9+/]+={0,2}$/.test(dataBase64)) {
    throw Object.assign(new Error("The question image is invalid."), { statusCode: 400 });
  }
  if (Buffer.byteLength(dataBase64, "base64") > 750_000) {
    throw Object.assign(new Error("Question images must be no larger than 750 KB."), { statusCode: 400 });
  }
  return {
    name: String(image.name ?? "question-image").trim().slice(0, 160) || "question-image",
    mimeType,
    dataBase64,
    altText: String(image.altText ?? "").trim().slice(0, 500) || undefined,
  };
}

function normalizeReferenceMaterials(materials, questions) {
  if (!Array.isArray(materials)) return [];
  if (materials.length > 20) {
    throw Object.assign(new Error("An activity can contain at most 20 reference materials."), { statusCode: 400 });
  }
  const questionIds = new Set((questions ?? []).map((question) => question.id));
  const materialIds = new Set();
  const normalized = materials.map((material, index) => {
    const id = String(material?.id ?? `reference-${index + 1}`).trim().slice(0, 160);
    const title = String(material?.title ?? "").trim().slice(0, 300);
    const content = String(material?.content ?? "").trim().slice(0, 50_000);
    const image = normalizeQuestionImage(material?.image);
    if (!id || materialIds.has(id) || !title) {
      throw Object.assign(new Error("Every reference material needs a unique ID and title."), { statusCode: 400 });
    }
    if (!content && !image) {
      throw Object.assign(new Error(`Reference material \"${title}\" needs text or an image.`), { statusCode: 400 });
    }
    materialIds.add(id);
    return {
      id,
      title,
      instructions: String(material?.instructions ?? "").trim().slice(0, 2000) || undefined,
      type: content && image ? "mixed" : image ? "image" : "text",
      content: content || undefined,
      image,
      linkedQuestionIds: [],
    };
  });
  const byId = new Map(normalized.map((material) => [material.id, material]));
  for (const question of questions ?? []) {
    if (!question.referenceMaterialId) continue;
    const material = byId.get(question.referenceMaterialId);
    if (!material || !questionIds.has(question.id)) {
      throw Object.assign(new Error("A question is linked to reference material that no longer exists."), { statusCode: 400 });
    }
    material.linkedQuestionIds.push(question.id);
  }
  return normalized;
}

function normalizeActivityQuestions(questions) {
  if (!Array.isArray(questions) || questions.length === 0) {
    throw Object.assign(new Error("Add at least one question before publishing."), { statusCode: 400 });
  }
  if (questions.length > 200) throw Object.assign(new Error("An activity can contain at most 200 questions."), { statusCode: 400 });
  const ids = new Set();
  return questions.map((question, index) => {
    const id = String(question?.id ?? `question-${index + 1}`).trim().slice(0, 160);
    const prompt = String(question?.prompt ?? "").trim().slice(0, 10_000);
    if (!id || ids.has(id) || !prompt) throw Object.assign(new Error("Every question needs a unique ID and prompt."), { statusCode: 400 });
    ids.add(id);
    const type = getQuestionType(question);
    const points = getQuestionPoints(question);
    const image = normalizeQuestionImage(question.image);
    if (type === "written") {
      const markingGuide = String(question.markingGuide ?? question.answer ?? "").trim().slice(0, 10_000);
      if (!markingGuide) throw Object.assign(new Error("Every written question needs a marking guide."), { statusCode: 400 });
      return {
        id, prompt, type, points, image,
        referenceMaterialId: String(question.referenceMaterialId ?? "").trim().slice(0, 160) || undefined,
        options: [], answer: "", explanation: "",
        markingGuide,
        maxWords: Math.max(20, Math.min(5000, Math.floor(Number(question.maxWords ?? 500)))),
      };
    }
    const options = Array.isArray(question.options) ? question.options.map((option) => String(option).trim()).filter(Boolean) : [];
    const answer = String(question.answer ?? "").trim();
    if (options.length < 2 || options.length > 8 || !options.includes(answer)) {
      throw Object.assign(new Error("Every objective question needs 2 to 8 options and one matching correct answer."), { statusCode: 400 });
    }
    return { id, prompt, type, points, image, referenceMaterialId: String(question.referenceMaterialId ?? "").trim().slice(0, 160) || undefined, options, answer, explanation: String(question.explanation ?? "").trim().slice(0, 10_000) };
  });
}

function buildStudentQuestion(question) {
  const { answer: _answer, explanation: _explanation, markingGuide: _markingGuide, ...safe } = question;
  return { ...safe, answer: "", explanation: "" };
}

function getActivitySubmissions(store, activityId) {
  return Object.values(store.submissions).filter((submission) => submission.activityId === activityId);
}

function buildSubmissionSummary(submission) {
  return {
    submissionId: submission.submissionId,
    profileId: submission.profileId,
    studentName: submission.studentName,
    quiksId: submission.quiksId,
    submittedAt: submission.submittedAt,
    score: submission.score,
    correctAnswers: submission.correctAnswers,
    totalQuestions: submission.totalQuestions,
    timeTakenSeconds: submission.timeTakenSeconds,
    status: "submitted",
    gradingStatus: submission.gradingStatus ?? "finalized",
    provisionalScore: submission.provisionalScore,
    totalPoints: submission.totalPoints,
    pointsAwarded: submission.pointsAwarded,
    securityEventCount: Number(submission.securityEventCount ?? 0),
    autoSubmitted: Boolean(submission.autoSubmitted),
  };
}

function buildSubmissionDetail(activity, submission, securityEvents = []) {
  const answerByQuestion = new Map((submission.answers ?? []).map((entry) => [entry.questionId, entry.answer]));
  const gradeByQuestion = new Map((submission.writtenGrades ?? []).map((entry) => [entry.questionId, entry]));
  return {
    ...buildSubmissionSummary(submission),
    teacherFeedback: submission.teacherFeedback,
    securityEvents: cloneValue(securityEvents),
    responses: (activity.questions ?? []).map((question) => {
      const grade = gradeByQuestion.get(question.id);
      return {
        questionId: question.id,
        prompt: question.prompt,
        type: getQuestionType(question),
        points: getQuestionPoints(question),
        answer: answerByQuestion.get(question.id) ?? "",
        correctAnswer: getQuestionType(question) === "objective" ? question.answer : undefined,
        markingGuide: getQuestionType(question) === "written" ? question.markingGuide : undefined,
        awardedPoints: getQuestionType(question) === "objective"
          ? (answerByQuestion.get(question.id) === question.answer ? getQuestionPoints(question) : 0)
          : grade?.awardedPoints,
        teacherFeedback: grade?.feedback,
      };
    }),
  };
}

function buildAbsentSummaries(store, activity) {
  if (getClassStatus(activity) !== "closed") {
    return [];
  }

  const activeMembers = getMembershipsForClass(store, activity.classId).filter(
    (membership) => membership.status === "active" && membership.role === "student"
  );
  const submittedProfileIds = new Set(
    getActivitySubmissions(store, activity.id).map((submission) => submission.profileId)
  );

  return activeMembers
    .filter((member) => !submittedProfileIds.has(member.profileId))
    .map((member) => ({
      profileId: member.profileId,
      studentName: member.name,
      quiksId: member.quiksId,
      score: 0,
      correctAnswers: 0,
      totalQuestions: activity.questionCount,
      timeTakenSeconds: 0,
      status: "absent",
    }));
}

function buildAbsentSummaryForProfile(store, activity, profileId) {
  return buildAbsentSummaries(store, activity).find((entry) => entry.profileId === profileId) ?? null;
}

function buildActivitySummary(store, activity, profileId) {
  const submissions = getActivitySubmissions(store, activity.id);
  const schoolResultsPublishedCount = Object.values(store.schoolResults ?? {}).filter(
    (result) => result.activityId === activity.id
  ).length;
  const ownSubmissions = submissions.filter((submission) => submission.profileId === profileId);
  const ownSubmission = [...ownSubmissions].sort((left, right) => right.submittedAt - left.submittedAt)[0];
  const attemptsAllowed = Math.max(1, Number(activity.attemptsAllowed ?? 1));

  return {
    activityId: activity.id,
    classId: activity.classId,
    className: store.classrooms[activity.classId]?.className ?? "Class",
    type: activity.type,
    title: activity.title,
    subjectId: activity.subjectId,
    subjectName: activity.subjectName,
    grade: activity.grade,
    level: activity.level,
    difficulty: activity.difficulty,
    focusMode: activity.focusMode,
    topicId: activity.topicId,
    topicLabel: activity.topicLabel,
    topicIds: Array.isArray(activity.topicIds)
      ? activity.topicIds
      : activity.topicId
        ? [activity.topicId]
        : [],
    topicLabels: Array.isArray(activity.topicLabels)
      ? activity.topicLabels
      : activity.topicLabel
        ? [activity.topicLabel]
        : [],
    customTopicLabel: activity.customTopicLabel,
    customTopicLabels: Array.isArray(activity.customTopicLabels)
      ? activity.customTopicLabels
      : activity.customTopicLabel
        ? [activity.customTopicLabel]
        : [],
    usesCustomSubject: Boolean(activity.usesCustomSubject),
    usesCustomTopic: Boolean(activity.usesCustomTopic),
    questionCount: activity.questionCount,
    durationMinutes: activity.durationMinutes,
    startAt: activity.startAt,
    endAt: activity.endAt,
    resultVisibility: activity.resultVisibility,
    questionOrderMode: activity.questionOrderMode,
    assessmentMode: activity.assessmentMode ?? "standard",
    assessmentFormat: activity.assessmentFormat ?? getAssessmentFormat(activity.questions),
    attemptsAllowed,
    navigationMode: activity.navigationMode ?? "free",
    exitPolicy: ["warn_record", "confirm_submit", "strict_submit"].includes(activity.exitPolicy) ? activity.exitPolicy : "warn_record",
    randomizeOptions: Boolean(activity.randomizeOptions),
    autoSubmit: activity.autoSubmit !== false,
    passMark: activity.passMark ?? 50,
    instructions: activity.instructions,
    deliveryMode: activity.deliveryMode ?? "online",
    offlineConfiguration: activity.offlineConfiguration,
    offlinePackageVersion: activity.offlinePackageVersion ?? 1,
    accessCodeRequired: Boolean(activity.accessCode),
    status: getClassStatus(activity),
    teacherProfileId: activity.teacherProfileId,
    teacherName: activity.teacherName,
    submissionCount: submissions.length,
    schoolLinked: Boolean(store.classrooms[activity.classId]?.schoolId),
    schoolResultsPublishedAt: activity.schoolResultsPublishedAt,
    schoolResultsPublishedCount,
    externalResultEntry: Boolean(activity.externalResultEntry),
    externalResultDate: activity.externalResultDate,
    manualEntryNote: activity.manualEntryNote,
    createdAt: activity.createdAt,
    submitted: ownSubmissions.length >= attemptsAllowed,
    score: ownSubmission?.score,
    referenceMaterialCount: Array.isArray(activity.referenceMaterials) ? activity.referenceMaterials.length : 0,
    administratorReviewRequired: Boolean(activity.administratorReviewRequired),
    reviewStatus: activity.reviewStatus ?? "published",
    reviewComment: activity.reviewComment,
    reviewRequestedAt: activity.reviewRequestedAt,
    reviewedAt: activity.reviewedAt,
    reviewerName: activity.reviewerName,
    sourceLessonNoteIds: Array.isArray(activity.sourceLessonNoteIds) ? activity.sourceLessonNoteIds : [],
    sourceLessonNoteTitles: Array.isArray(activity.sourceLessonNoteTitles) ? activity.sourceLessonNoteTitles : [],
  };
}

function normalizeOfflineDelivery(payload, isTest, endAt) {
  const deliveryMode = ["offline_sync", "offline_standalone"].includes(payload.deliveryMode) ? payload.deliveryMode : "online";
  if (deliveryMode === "online") return { deliveryMode, offlineConfiguration: undefined };
  if (!isTest) throw new Error("Offline deployment is available for tests and examinations.");
  const input = payload.offlineConfiguration ?? {};
  const packageExpiresAt = Number(input.packageExpiresAt);
  if (!Number.isFinite(packageExpiresAt) || packageExpiresAt <= Date.now()) throw new Error("Choose a future offline package expiry date and time.");
  if (packageExpiresAt < endAt) throw new Error("The offline package cannot expire before the activity closes.");
  const deploymentFormat = ["android", "exam_hub", "printable_pdf"].includes(input.deploymentFormat) ? input.deploymentFormat : "android";
  const responseMode = ["paper", "device_export", "exam_hub"].includes(input.responseMode) ? input.responseMode : "paper";
  if (deploymentFormat === "exam_hub" && responseMode !== "exam_hub") throw new Error("Exam Hub deployment must submit responses to Exam Hub.");
  if (deploymentFormat === "printable_pdf" && responseMode !== "paper") throw new Error("Printable-paper deployment must collect answers on paper.");
  if (deploymentFormat === "android" && responseMode === "exam_hub") throw new Error("Exam Hub response handling requires an Exam Hub deployment.");
  if ((deploymentFormat === "exam_hub" || responseMode === "paper") && deliveryMode !== "offline_standalone") throw new Error("Exam Hub and paper deployment are school-managed standalone modes.");
  const parsedMaxDevices = Number(input.maxDevices ?? 1);
  if (!Number.isFinite(parsedMaxDevices) || parsedMaxDevices < 1) throw new Error("Enter a valid maximum candidate/device count.");
  return {
    deliveryMode,
    offlineConfiguration: {
      deploymentFormat,
      responseMode,
      packageExpiresAt,
      maxDevices: Math.max(1, Math.min(5000, Math.floor(parsedMaxDevices))),
      allowLocalResponseExport: deliveryMode === "offline_standalone" && input.allowLocalResponseExport !== false,
      includeTeacherPackage: input.includeTeacherPackage !== false,
      showQuestionPoints: input.showQuestionPoints !== false,
    },
  };
}

export async function upsertClassroomProfile(profile, appVariant) {
  return mutateStore(async (store) => {
    store.profiles[profile.id] = normalizeProfileRecord(profile, appVariant);
    return cloneValue(store.profiles[profile.id]);
  });
}

export async function createClassroom(teacherProfile, className, appVariant, subject = null) {
  return mutateStore(async (store) => {
    if (normalizeRole(teacherProfile.role) !== "teacher") {
      throw new Error("Only teachers can create classes.");
    }
    const cleanClassName = String(className ?? "").trim();
    if (!cleanClassName || cleanClassName.length > 100) throw new Error("Enter a class name of 1–100 characters.");
    const subjectName = subject ? String(subject.name ?? "").trim() : "";
    const subjectId = subject ? String(subject.id ?? "custom").trim().toLowerCase() : "";
    if (subject && (!subjectName || subjectName.length > 100)) throw new Error("Enter a subject name of 1–100 characters.");
    if (subject && !/^[a-z0-9][a-z0-9-]{0,99}$/.test(subjectId)) throw new Error("Choose a valid subject.");

    store.profiles[teacherProfile.id] = normalizeProfileRecord(teacherProfile, appVariant);

    const classroomId = randomUUID();
    const classCode = newClassCode(store);
    const createdAt = Date.now();

    store.classrooms[classroomId] = {
      id: classroomId,
      classCode,
      className: cleanClassName,
      subjectId: subject ? subjectId : null,
      subjectName: subject ? subjectName : null,
      teacherProfileId: teacherProfile.id,
      teacherName: teacherProfile.name,
      schoolId: teacherProfile.schoolId ?? null,
      appVariant,
      createdAt,
    };

    const membershipId = randomUUID();
    store.memberships[membershipId] = {
      membershipId,
      classId: classroomId,
      profileId: teacherProfile.id,
      quiksId: teacherProfile.quiksId,
      name: teacherProfile.name,
      role: "teacher",
      status: "active",
      requestedBy: "teacher",
      createdAt,
      joinedAt: createdAt,
    };

    return buildClassroomSummary(store, store.classrooms[classroomId]);
  });
}

export async function listClassroomsForProfile(profile, appVariant) {
  return mutateStore(async (store) => {
    store.profiles[profile.id] = normalizeProfileRecord(profile, appVariant);

    const classes = Object.values(store.classrooms)
      .filter((classroom) => classroom.appVariant === appVariant)
      .filter((classroom) => sameSchool(classroom, profile))
      .filter((classroom) =>
        Object.values(store.memberships).some(
          (membership) => membership.classId === classroom.id && membership.profileId === profile.id
        )
      )
      .sort((left, right) => right.createdAt - left.createdAt)
      .map((classroom) => {
        const summary = buildClassroomSummary(store, classroom);
        // A join request is not permission to read other people's invitations.
        return classroom.teacherProfileId === profile.id ? summary : {
          ...summary, pendingTeacherApprovals: [], pendingStudentApprovals: [],
        };
      });

    return classes;
  });
}

export async function getClassroomDetails(profile, classId, appVariant) {
  return mutateStore(async (store) => {
    store.profiles[profile.id] = normalizeProfileRecord(profile, appVariant);
    const classroom = store.classrooms[classId];
    if (!classroom) {
      throw new Error("Class not found.");
    }

    const membership = getMembershipsForClass(store, classId).find((entry) => entry.profileId === profile.id);
    const isTeacher = classroom.teacherProfileId === profile.id;
    if (!membership && !isTeacher) {
      throw new Error("This profile is not part of the class.");
    }

    return buildClassroomDetails(store, classroom);
  });
}

export async function requestJoinClass(studentProfile, classCode, appVariant) {
  return mutateStore(async (store) => {
    if (normalizeRole(studentProfile.role) !== "student") {
      throw new Error("Only students can request to join a class.");
    }

    store.profiles[studentProfile.id] = normalizeProfileRecord(studentProfile, appVariant);
    const classroom = Object.values(store.classrooms).find(
      (entry) => entry.classCode === classCode.trim().toUpperCase() && entry.appVariant === appVariant
    );
    if (!classroom) {
      throw new Error("Class code not found.");
    }

    const existing = findMembershipByQuiksId(store, classroom.id, studentProfile.quiksId);
    if (existing) {
      throw new Error("This student already has a join request or membership in the class.");
    }

    const membershipId = randomUUID();
    store.memberships[membershipId] = {
      membershipId,
      classId: classroom.id,
      profileId: studentProfile.id,
      quiksId: studentProfile.quiksId,
      name: studentProfile.name,
      role: "student",
      status: "pending_teacher_approval",
      requestedBy: "student",
      createdAt: Date.now(),
    };

    return {
      classroom: buildClassroomSummary(store, classroom),
      message: `${studentProfile.name} requested to join ${classroom.className}.`,
    };
  });
}

export async function acceptClassInviteLink(studentProfile, classCode, appVariant) {
  return mutateStore(async (store) => {
    if (normalizeRole(studentProfile.role) !== "student") {
      throw new Error("Only student profiles can accept a class invitation.");
    }

    store.profiles[studentProfile.id] = normalizeProfileRecord(studentProfile, appVariant);
    const classroom = Object.values(store.classrooms).find(
      (entry) => entry.classCode === classCode.trim().toUpperCase() && entry.appVariant === appVariant
    );
    if (!classroom) {
      throw new Error("This class invitation is no longer valid.");
    }

    const existing = findMembershipByQuiksId(store, classroom.id, studentProfile.quiksId);
    if (existing?.status === "active") {
      return {
        classroom: buildClassroomSummary(store, classroom),
        message: `${studentProfile.name} is already part of ${classroom.className}.`,
      };
    }

    const now = Date.now();
    const membershipId = existing?.membershipId ?? randomUUID();
    store.memberships[membershipId] = {
      ...(existing ?? {}),
      membershipId,
      classId: classroom.id,
      profileId: studentProfile.id,
      quiksId: studentProfile.quiksId,
      name: studentProfile.name,
      role: "student",
      status: "active",
      requestedBy: "teacher_invite_link",
      createdAt: existing?.createdAt ?? now,
      joinedAt: now,
      updatedAt: now,
    };

    return {
      classroom: buildClassroomSummary(store, classroom),
      message: `${studentProfile.name} is now part of ${classroom.className}.`,
    };
  });
}

export async function inviteStudentToClass(teacherProfile, classId, studentQuiksId, appVariant) {
  return mutateStore(async (store) => {
    store.profiles[teacherProfile.id] = normalizeProfileRecord(teacherProfile, appVariant);
    const classroom = store.classrooms[classId];
    ensureTeacherOwnsClass(classroom, teacherProfile.id);

    const normalizedQuiksId = studentQuiksId.trim().toUpperCase();
    const student = Object.values(store.profiles).find(
      (profile) =>
        profile.quiksId === normalizedQuiksId &&
        profile.role === "student" &&
        profile.appVariant === classroom.appVariant
    );
    if (!student) {
      throw new Error("Student ID was not found in this app variant.");
    }

    const existing = findMembershipByQuiksId(store, classroom.id, normalizedQuiksId);
    if (existing) {
      throw new Error("This student already has an invite or membership in the class.");
    }

    const membershipId = randomUUID();
    store.memberships[membershipId] = {
      membershipId,
      classId,
      profileId: student.profileId,
      quiksId: normalizedQuiksId,
      name: student.name,
      role: "student",
      status: "pending_student_approval",
      requestedBy: "teacher",
      createdAt: Date.now(),
    };

    return {
      classroom: buildClassroomSummary(store, classroom),
      message: `Invite sent to ${student.name}.`,
    };
  });
}

export async function updateClassroomName(teacherProfile, classId, className, appVariant) {
  return mutateStore(async (store) => {
    store.profiles[teacherProfile.id] = normalizeProfileRecord(teacherProfile, appVariant);
    const classroom = store.classrooms[classId];
    ensureTeacherOwnsClass(classroom, teacherProfile.id);

    classroom.className = className.trim();

    return {
      classroom: buildClassroomSummary(store, classroom),
      message: "Class name updated.",
    };
  });
}

export async function deleteClassroom(teacherProfile, classId, appVariant) {
  return mutateStore(async (store) => {
    backfillSchoolResults(store);
    store.profiles[teacherProfile.id] = normalizeProfileRecord(teacherProfile, appVariant);
    const classroom = store.classrooms[classId];
    ensureTeacherOwnsClass(classroom, teacherProfile.id);
    const activityIds = new Set(Object.values(store.activities).filter((item) => item.classId === classId).map((item) => item.id));
    Object.keys(store.memberships).forEach((id) => { if (store.memberships[id].classId === classId) delete store.memberships[id]; });
    Object.keys(store.activities).forEach((id) => { if (activityIds.has(id)) delete store.activities[id]; });
    Object.keys(store.submissions).forEach((id) => { if (activityIds.has(store.submissions[id].activityId)) delete store.submissions[id]; });
    Object.keys(store.lessonNotes).forEach((id) => { if (store.lessonNotes[id].classId === classId) delete store.lessonNotes[id]; });
    Object.keys(store.chatMessages).forEach((id) => { if (store.chatMessages[id].classId === classId) delete store.chatMessages[id]; });
    delete store.classrooms[classId];
    return { message: `${classroom.className} was deleted.` };
  });
}

export async function removeClassroomMember(teacherProfile, classId, membershipId, appVariant) {
  return mutateStore(async (store) => {
    store.profiles[teacherProfile.id] = normalizeProfileRecord(teacherProfile, appVariant);
    const classroom = store.classrooms[classId];
    ensureTeacherOwnsClass(classroom, teacherProfile.id);
    const membership = store.memberships[membershipId];

    if (!membership || membership.classId !== classId) {
      throw new Error("Member record not found.");
    }

    if (membership.profileId === teacherProfile.id || membership.role === "teacher") {
      throw new Error("The class teacher cannot be removed from the class.");
    }

    delete store.memberships[membershipId];

    return {
      classroom: buildClassroomSummary(store, classroom),
      message: `${membership.name} was removed from the class.`,
    };
  });
}

export async function respondToMembershipRequest(actorProfile, classId, membershipId, decision, appVariant) {
  return mutateStore(async (store) => {
    store.profiles[actorProfile.id] = normalizeProfileRecord(actorProfile, appVariant);
    const classroom = store.classrooms[classId];
    const membership = store.memberships[membershipId];

    if (!classroom || !membership || membership.classId !== classId) {
      throw new Error("Membership request not found.");
    }

    const isTeacherApproval =
      membership.status === "pending_teacher_approval" && classroom.teacherProfileId === actorProfile.id;
    const isStudentApproval =
      membership.status === "pending_student_approval" && membership.profileId === actorProfile.id;

    if (!isTeacherApproval && !isStudentApproval) {
      throw new Error("This profile cannot respond to that request.");
    }

    if (decision === "approve") {
      membership.status = "active";
      membership.joinedAt = Date.now();
      membership.updatedAt = Date.now();
      membership.name = store.profiles[membership.profileId]?.name ?? membership.name;
    } else {
      delete store.memberships[membershipId];
    }

    return {
      classroom: buildClassroomSummary(store, classroom),
      message:
        decision === "approve"
          ? `${membership.name} is now part of ${classroom.className}.`
          : `${membership.name}'s class request was declined.`,
    };
  });
}

export async function createClassroomActivity(payload, appVariant) {
  return mutateStore(async (store) => {
    store.profiles[payload.teacherProfile.id] = normalizeProfileRecord(payload.teacherProfile, appVariant);
    const classroom = store.classrooms[payload.classId];
    ensureTeacherOwnsClass(classroom, payload.teacherProfile.id);

    const normalizedQuestions = normalizeActivityQuestions(payload.questions);
    const normalizedReferenceMaterials = normalizeReferenceMaterials(payload.referenceMaterials, normalizedQuestions);
    const questionCount = normalizedQuestions.length;
    const durationMinutes = Math.max(5, Number(payload.durationMinutes ?? 30));
    const now = Date.now();
    const isTest = payload.type === "test" || payload.type === "exam";
    const explicitStartAt = Number(payload.startAt ?? 0);
    const explicitEndAt = Number(payload.endAt ?? 0);
    const startAt = Number.isFinite(explicitStartAt) && explicitStartAt > now
      ? explicitStartAt
      : isTest
        ? now + Math.max(0, Number(payload.startInMinutes ?? 0)) * 60 * 1000
        : now;
    const endAt = Number.isFinite(explicitEndAt) && explicitEndAt > startAt
      ? explicitEndAt
      : isTest
        ? startAt + durationMinutes * 60 * 1000
        : startAt + Math.max(1, Number(payload.availabilityHours ?? 24)) * 60 * 60 * 1000;
    const activityId = randomUUID();
    const offline = normalizeOfflineDelivery(payload, isTest, endAt);
    const administratorReviewRequired = Boolean(payload.administratorReviewRequired);
    if (administratorReviewRequired && !classroom.schoolId) {
      throw Object.assign(new Error("Administrator review is available only for a school-linked class."), { statusCode: 400 });
    }

    const topicIds = Array.isArray(payload.topicIds)
      ? payload.topicIds.filter((topicId) => typeof topicId === "string" && topicId.trim())
      : payload.topicId
        ? [payload.topicId]
        : [];
    const topicLabels = Array.isArray(payload.topicLabels)
      ? payload.topicLabels.filter((topicLabel) => typeof topicLabel === "string" && topicLabel.trim())
      : payload.topicLabel
        ? [payload.topicLabel]
        : [];

    store.activities[activityId] = {
      id: activityId,
      classId: payload.classId,
      type: payload.type === "exam" ? "exam" : isTest ? "test" : "assignment",
      title: payload.title.trim(),
      subjectId: payload.subject.id,
      subjectName: payload.subject.name,
      usesCustomSubject: Boolean(payload.usesCustomSubject),
      grade: payload.grade,
      level: payload.level,
      difficulty: payload.difficulty,
      focusMode: payload.focusMode ?? "general",
      topicId: topicIds[0],
      topicLabel: topicLabels.join(", ") || undefined,
      topicIds,
      topicLabels,
      customTopicLabel: typeof payload.customTopicLabel === "string" ? payload.customTopicLabel.trim() : undefined,
      customTopicLabels: Array.isArray(payload.customTopicLabels)
        ? payload.customTopicLabels.filter((topicLabel) => typeof topicLabel === "string" && topicLabel.trim())
        : typeof payload.customTopicLabel === "string" && payload.customTopicLabel.trim()
          ? [payload.customTopicLabel.trim()]
          : [],
      usesCustomTopic: Boolean(payload.usesCustomTopic),
      durationMinutes,
      startAt,
      endAt,
      resultVisibility: payload.resultVisibility ?? "private",
      questionOrderMode: payload.questionOrderMode ?? "same",
      assessmentMode: isTest && payload.assessmentMode === "cbt" ? "cbt" : "standard",
      assessmentFormat: getAssessmentFormat(normalizedQuestions),
      attemptsAllowed: Math.max(1, Math.min(10, Math.floor(Number(payload.attemptsAllowed ?? 1)))),
      navigationMode: payload.navigationMode === "linear" ? "linear" : "free",
      exitPolicy: ["warn_record", "confirm_submit", "strict_submit"].includes(payload.exitPolicy) ? payload.exitPolicy : "warn_record",
      randomizeOptions: Boolean(payload.randomizeOptions),
      autoSubmit: payload.autoSubmit !== false,
      passMark: Math.max(0, Math.min(100, Number(payload.passMark ?? 50))),
      instructions: String(payload.instructions ?? "").trim().slice(0, 2000) || undefined,
      deliveryMode: offline.deliveryMode,
      offlineConfiguration: offline.offlineConfiguration,
      offlinePackageVersion: 1,
      accessCode: isTest ? String(payload.accessCode ?? "").trim().slice(0, 32) || undefined : undefined,
      questions: normalizedQuestions,
      referenceMaterials: normalizedReferenceMaterials,
      questionCount,
      teacherProfileId: payload.teacherProfile.id,
      teacherName: payload.teacherProfile.name,
      createdAt: Date.now(),
      administratorReviewRequired,
      reviewStatus: administratorReviewRequired ? "pending_review" : "published",
      reviewRequestedAt: administratorReviewRequired ? Date.now() : undefined,
      sourceLessonNoteIds: Array.isArray(payload.sourceLessonNoteIds)
        ? [...new Set(payload.sourceLessonNoteIds.map((value) => String(value).trim()).filter(Boolean))].slice(0, 10)
        : [],
      sourceLessonNoteTitles: Array.isArray(payload.sourceLessonNoteTitles)
        ? payload.sourceLessonNoteTitles.map((value) => String(value).trim().slice(0, 200)).filter(Boolean).slice(0, 10)
        : [],
    };

    return buildActivitySummary(store, store.activities[activityId], payload.teacherProfile.id);
  });
}

export async function createManualClassroomResults(teacherProfile, payload, appVariant) {
  return mutateStore(async (store) => {
    store.profiles[teacherProfile.id] = normalizeProfileRecord(teacherProfile, appVariant);
    const classroom = store.classrooms[payload.classId];
    ensureTeacherOwnsClass(classroom, teacherProfile.id);
    if (classroom.appVariant !== appVariant) {
      throw Object.assign(new Error("This class belongs to another Quiks variant."), { statusCode: 403 });
    }

    const title = String(payload.title ?? "").trim();
    const subject = String(payload.subject ?? "").trim();
    const note = String(payload.note ?? "").trim().slice(0, 500) || undefined;
    const type = ["assignment", "test", "exam"].includes(payload.type) ? payload.type : null;
    const resultDate = Number(payload.resultDate);
    const totalPoints = Number(payload.totalPoints);
    const now = Date.now();
    if (!title || title.length > 160) throw Object.assign(new Error("Enter an activity title of no more than 160 characters."), { statusCode: 400 });
    if (!subject || subject.length > 120) throw Object.assign(new Error("Enter the subject for this result."), { statusCode: 400 });
    if (!type) throw Object.assign(new Error("Choose whether this result is an assignment, test or exam."), { statusCode: 400 });
    if (!Number.isFinite(resultDate) || resultDate < Date.UTC(2000, 0, 1) || resultDate > now + 86_400_000) {
      throw Object.assign(new Error("Enter a valid result date that is not in the future."), { statusCode: 400 });
    }
    if (!Number.isFinite(totalPoints) || totalPoints <= 0 || totalPoints > 100_000) {
      throw Object.assign(new Error("Enter a valid maximum obtainable mark."), { statusCode: 400 });
    }
    if (!Array.isArray(payload.entries) || payload.entries.length === 0 || payload.entries.length > 1000) {
      throw Object.assign(new Error("Enter a mark for at least one student."), { statusCode: 400 });
    }

    const activeStudents = new Map(
      getMembershipsForClass(store, classroom.id)
        .filter((membership) => membership.status === "active" && membership.role === "student")
        .map((membership) => [membership.membershipId, membership])
    );
    const seenMemberships = new Set();
    const entries = payload.entries.map((entry) => {
      const membershipId = String(entry?.membershipId ?? "").trim();
      const membership = activeStudents.get(membershipId);
      const pointsAwarded = Number(entry?.pointsAwarded);
      if (!membership) throw Object.assign(new Error("One of the selected students is not an active member of this class."), { statusCode: 400 });
      if (seenMemberships.has(membershipId)) throw Object.assign(new Error("Each student can have only one mark in this result entry."), { statusCode: 400 });
      if (!Number.isFinite(pointsAwarded) || pointsAwarded < 0 || pointsAwarded > totalPoints) {
        throw Object.assign(new Error(`Enter every mark from 0 to ${totalPoints}.`), { statusCode: 400 });
      }
      seenMemberships.add(membershipId);
      return { membership, pointsAwarded: Math.round(pointsAwarded * 100) / 100 };
    });

    const activityId = randomUUID();
    store.activities[activityId] = {
      id: activityId,
      classId: classroom.id,
      type,
      title,
      subjectId: `external:${subject.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 80) || "subject"}`,
      subjectName: subject,
      usesCustomSubject: true,
      grade: classroom.className,
      level: 1,
      difficulty: "intermediate",
      focusMode: "general",
      durationMinutes: 0,
      startAt: resultDate,
      endAt: resultDate,
      resultVisibility: "private",
      questionOrderMode: "same",
      assessmentMode: "standard",
      assessmentFormat: "objective",
      attemptsAllowed: 1,
      navigationMode: "free",
      exitPolicy: "warn_record",
      randomizeOptions: false,
      autoSubmit: false,
      passMark: 50,
      deliveryMode: "online",
      offlinePackageVersion: 1,
      questions: [],
      questionCount: 0,
      teacherProfileId: teacherProfile.id,
      teacherName: teacherProfile.name,
      externalResultEntry: true,
      externalResultDate: resultDate,
      manualEntryNote: note,
      createdAt: now,
    };

    entries.forEach(({ membership, pointsAwarded }) => {
      const submissionId = randomUUID();
      store.submissions[submissionId] = {
        submissionId,
        activityId,
        profileId: membership.profileId,
        studentName: membership.name,
        quiksId: membership.quiksId,
        score: Math.round(pointsAwarded / totalPoints * 10_000) / 100,
        gradingStatus: "finalized",
        pointsAwarded,
        totalPoints,
        answers: [],
        writtenGrades: [],
        correctAnswers: 0,
        totalQuestions: 0,
        timeTakenSeconds: 0,
        submittedAt: resultDate,
        attemptNumber: 1,
        autoSubmitted: false,
        securityEventCount: 0,
        scoreSource: "teacher_manual",
        manualEntryNote: note,
        enteredAt: now,
        enteredBy: teacherProfile.id,
      };
    });

    return {
      activity: buildActivitySummary(store, store.activities[activityId], teacherProfile.id),
      createdCount: entries.length,
    };
  });
}

export async function deleteClassroomActivity(teacherProfile, activityId, appVariant) {
  return mutateStore(async (store) => {
    backfillSchoolResults(store);
    store.profiles[teacherProfile.id] = normalizeProfileRecord(teacherProfile, appVariant);
    const activity = store.activities[activityId];
    if (!activity) throw new Error("Activity not found.");
    ensureTeacherOwnsClass(store.classrooms[activity.classId], teacherProfile.id);
    Object.keys(store.submissions).forEach((id) => { if (store.submissions[id].activityId === activityId) delete store.submissions[id]; });
    delete store.activities[activityId];
    return { message: `${activity.title} was deleted.` };
  });
}

export async function createLessonNote(payload, appVariant) {
  return mutateStore(async (store) => {
    const { teacherProfile } = payload;
    store.profiles[teacherProfile.id] = normalizeProfileRecord(teacherProfile, appVariant);
    const classroom = store.classrooms[payload.classId];
    ensureTeacherOwnsClass(classroom, teacherProfile.id);
    const title = String(payload.title || [payload.subject, payload.topic].filter(Boolean).join(": ") || "Lesson Note").trim();
    const content = cleanStoredLessonNoteText(payload.content);
    if (!title || !content) throw new Error("Lesson-note title and content are required.");
    if (content.length > 50000) throw new Error("Lesson-note content can contain up to 50,000 characters.");
    const attachment = payload.attachment;
    validateLessonNoteAttachment(attachment);
    const noteId = randomUUID();
    const now = Date.now();
    store.lessonNotes[noteId] = {
      noteId,
      classId: payload.classId,
      title,
      subject: String(payload.subject ?? "").trim(),
      topic: String(payload.topic ?? "").trim(),
      originalContent: content,
      content,
      illustrations: normalizeLessonNoteIllustrations(payload.illustrations),
      refinementLevel: payload.refinementLevel ?? "none",
      status: payload.status === "published" ? "published" : "draft",
      studentAccess: payload.studentAccess === "read_only" ? "read_only" : "allow_download",
      teacherProfileId: teacherProfile.id,
      teacherName: teacherProfile.name,
      attachmentName: attachment?.name ? String(attachment.name) : undefined,
      attachmentMimeType: attachment?.mimeType ? String(attachment.mimeType) : undefined,
      attachmentSize: Number(attachment?.size ?? 0) || undefined,
      attachmentDataBase64: attachment?.dataBase64 ? String(attachment.dataBase64) : undefined,
      createdAt: now,
      updatedAt: now,
      publishedAt: payload.status === "published" ? now : undefined,
    };
    return buildLessonNoteSummary(store.lessonNotes[noteId]);
  });
}

export async function updateLessonNote(payload, appVariant) {
  return mutateStore(async (store) => {
    const { teacherProfile } = payload;
    store.profiles[teacherProfile.id] = normalizeProfileRecord(teacherProfile, appVariant);
    const note = store.lessonNotes[payload.noteId];
    if (!note) throw new Error("Lesson note not found.");
    ensureTeacherOwnsClass(store.classrooms[note.classId], teacherProfile.id);
    if (typeof payload.title === "string") note.title = payload.title.trim();
    if (typeof payload.subject === "string") note.subject = payload.subject.trim();
    if (typeof payload.topic === "string") note.topic = payload.topic.trim();
    if (typeof payload.content === "string") note.content = cleanStoredLessonNoteText(payload.content);
    if (Array.isArray(payload.illustrations)) note.illustrations = normalizeLessonNoteIllustrations(payload.illustrations);
    if (payload.attachment?.dataBase64) {
      validateLessonNoteAttachment(payload.attachment);
      note.attachmentName = String(payload.attachment.name ?? "lesson-note");
      note.attachmentMimeType = String(payload.attachment.mimeType ?? "application/octet-stream");
      note.attachmentSize = Number(payload.attachment.size ?? 0) || undefined;
      note.attachmentDataBase64 = String(payload.attachment.dataBase64);
    }
    if (["none", "minimal", "rich", "deep"].includes(payload.refinementLevel)) note.refinementLevel = payload.refinementLevel;
    if (payload.status === "draft" || payload.status === "published") {
      note.status = payload.status;
      if (payload.status === "published" && !note.publishedAt) note.publishedAt = Date.now();
    }
    if (payload.studentAccess === "read_only" || payload.studentAccess === "allow_download") note.studentAccess = payload.studentAccess;
    note.updatedAt = Date.now();
    if (!note.title || !note.content) throw new Error("Lesson-note title and content are required.");
    if (note.content.length > 50000) throw new Error("Lesson-note content can contain up to 50,000 characters.");
    return buildLessonNoteSummary(note);
  });
}

export async function listLessonNotes(profile, classId, appVariant) {
  return mutateStore(async (store) => {
    store.profiles[profile.id] = normalizeProfileRecord(profile, appVariant);
    const classroom = store.classrooms[classId];
    ensureProfileCanAccessClass(store, classroom, profile.id);
    const isTeacher = classroom.teacherProfileId === profile.id;
    return getSortedLessonNotes(store, classId).filter((note) => isTeacher || note.status === "published");
  });
}

export async function getLessonNoteForTeacher(teacherProfile, noteId, appVariant) {
  return mutateStore(async (store) => {
    store.profiles[teacherProfile.id] = normalizeProfileRecord(teacherProfile, appVariant);
    const note = store.lessonNotes[noteId];
    if (!note) throw new Error("Lesson note not found.");
    ensureTeacherOwnsClass(store.classrooms[note.classId], teacherProfile.id);
    return buildLessonNoteSummary(note);
  });
}

export async function getLessonNoteAttachment(profile, noteId, appVariant) {
  return mutateStore(async (store) => {
    store.profiles[profile.id] = normalizeProfileRecord(profile, appVariant);
    const note = store.lessonNotes[noteId];
    if (!note) throw new Error("Lesson note not found.");
    const classroom = store.classrooms[note.classId];
    ensureProfileCanAccessClass(store, classroom, profile.id);
    if (classroom.teacherProfileId !== profile.id && note.status !== "published") throw new Error("This lesson note is not available yet.");
    if (classroom.teacherProfileId !== profile.id && note.studentAccess === "read_only") throw new Error("The teacher made this lesson note read-only.");
    if (!note.attachmentDataBase64) throw new Error("This lesson note has no attachment.");
    return { name: note.attachmentName ?? "lesson-note", mimeType: note.attachmentMimeType ?? "application/octet-stream", dataBase64: note.attachmentDataBase64 };
  });
}

export async function deleteLessonNote(teacherProfile, noteId, appVariant) {
  return mutateStore(async (store) => {
    store.profiles[teacherProfile.id] = normalizeProfileRecord(teacherProfile, appVariant);
    const note = store.lessonNotes[noteId];
    if (!note) throw new Error("Lesson note not found.");
    ensureTeacherOwnsClass(store.classrooms[note.classId], teacherProfile.id);
    delete store.lessonNotes[noteId];
    return { message: `${note.title} was deleted.` };
  });
}

export async function listClassChatMessages(profile, classId, appVariant) {
  return mutateStore(async (store) => {
    store.profiles[profile.id] = normalizeProfileRecord(profile, appVariant);
    ensureProfileCanAccessClass(store, store.classrooms[classId], profile.id);
    return getSortedChatMessages(store, classId);
  });
}

export async function sendClassChatMessage(profile, classId, text, appVariant) {
  return mutateStore(async (store) => {
    store.profiles[profile.id] = normalizeProfileRecord(profile, appVariant);
    ensureProfileCanAccessClass(store, store.classrooms[classId], profile.id);
    const messageText = String(text ?? "").trim();
    if (!messageText) throw new Error("Type a message before sending.");
    if (messageText.length > 2000) throw new Error("Messages can contain up to 2,000 characters.");
    const messageId = randomUUID();
    store.chatMessages[messageId] = { messageId, classId, senderProfileId: profile.id, senderName: profile.name, senderRole: normalizeRole(profile.role), text: messageText, createdAt: Date.now() };
    const excessMessages = Object.values(store.chatMessages)
      .filter((message) => message.classId === classId)
      .sort((left, right) => left.createdAt - right.createdAt)
      .slice(0, -500);
    excessMessages.forEach((message) => delete store.chatMessages[message.messageId]);
    return cloneValue(store.chatMessages[messageId]);
  });
}

export async function duplicateActivity(teacherProfile, activityId, appVariant) {
  return mutateStore(async (store) => {
    store.profiles[teacherProfile.id] = normalizeProfileRecord(teacherProfile, appVariant);
    const sourceActivity = store.activities[activityId];
    if (!sourceActivity) {
      throw new Error("Activity not found.");
    }

    const classroom = store.classrooms[sourceActivity.classId];
    ensureTeacherOwnsClass(classroom, teacherProfile.id);

    const nextActivityId = randomUUID();
    const now = Date.now();
    const startAt = sourceActivity.type === "test" || sourceActivity.type === "exam" ? now + 5 * 60 * 1000 : now;
    const endAt =
      sourceActivity.type === "test" || sourceActivity.type === "exam"
        ? startAt + sourceActivity.durationMinutes * 60 * 1000
        : startAt + 24 * 60 * 60 * 1000;

    store.activities[nextActivityId] = {
      ...cloneValue(sourceActivity),
      id: nextActivityId,
      title: `${sourceActivity.title} Copy`,
      startAt,
      endAt,
      createdAt: now,
      reviewStatus: sourceActivity.administratorReviewRequired ? "pending_review" : "published",
      reviewRequestedAt: sourceActivity.administratorReviewRequired ? now : undefined,
      reviewComment: undefined,
      reviewedAt: undefined,
      reviewerName: undefined,
    };

    return buildActivitySummary(store, store.activities[nextActivityId], teacherProfile.id);
  });
}

export async function updateClassroomActivity(payload, appVariant) {
  return mutateStore(async (store) => {
    store.profiles[payload.teacherProfile.id] = normalizeProfileRecord(payload.teacherProfile, appVariant);
    const classroom = store.classrooms[payload.classId];
    ensureTeacherOwnsClass(classroom, payload.teacherProfile.id);

    const activity = store.activities[payload.activityId];
    if (!activity || activity.classId !== payload.classId) {
      throw new Error("Activity not found.");
    }

    if ((activity.type === "test" || activity.type === "exam") && activity.startAt - Date.now() <= 5 * 60 * 1000) {
      throw new Error("Tests can no longer be edited within 5 minutes of the start time.");
    }

    const normalizedQuestions = normalizeActivityQuestions(payload.questions);
    const normalizedReferenceMaterials = normalizeReferenceMaterials(payload.referenceMaterials, normalizedQuestions);
    const questionCount = normalizedQuestions.length;
    const durationMinutes = Math.max(1, Number(payload.durationMinutes ?? 1));
    const explicitStartAt = Number(payload.startAt ?? 0);
    const explicitEndAt = Number(payload.endAt ?? 0);
    const startAt = Number.isFinite(explicitStartAt) && explicitStartAt > 0 ? explicitStartAt : activity.startAt;
    const endAt = Number.isFinite(explicitEndAt) && explicitEndAt > startAt ? explicitEndAt : activity.endAt;
    const isTest = payload.type === "test" || payload.type === "exam";
    const offline = normalizeOfflineDelivery(payload, isTest, endAt);
    const administratorReviewRequired = Boolean(payload.administratorReviewRequired || activity.administratorReviewRequired);
    if (administratorReviewRequired && !classroom.schoolId) {
      throw Object.assign(new Error("Administrator review is available only for a school-linked class."), { statusCode: 400 });
    }

    activity.type = payload.type === "exam" ? "exam" : payload.type === "test" ? "test" : "assignment";
    activity.title = payload.title.trim();
    activity.subjectId = payload.subject.id;
    activity.subjectName = payload.subject.name;
    activity.usesCustomSubject = Boolean(payload.usesCustomSubject);
    activity.grade = payload.grade;
    activity.level = payload.level;
    activity.difficulty = payload.difficulty;
    activity.focusMode = payload.focusMode ?? "general";
    const topicIds = Array.isArray(payload.topicIds)
      ? payload.topicIds.filter((topicId) => typeof topicId === "string" && topicId.trim())
      : payload.topicId
        ? [payload.topicId]
        : [];
    const topicLabels = Array.isArray(payload.topicLabels)
      ? payload.topicLabels.filter((topicLabel) => typeof topicLabel === "string" && topicLabel.trim())
      : payload.topicLabel
        ? [payload.topicLabel]
        : [];
    activity.topicId = topicIds[0];
    activity.topicLabel = topicLabels.join(", ") || undefined;
    activity.topicIds = topicIds;
    activity.topicLabels = topicLabels;
    activity.customTopicLabel = typeof payload.customTopicLabel === "string" ? payload.customTopicLabel.trim() : undefined;
    activity.customTopicLabels = Array.isArray(payload.customTopicLabels)
      ? payload.customTopicLabels.filter((topicLabel) => typeof topicLabel === "string" && topicLabel.trim())
      : typeof payload.customTopicLabel === "string" && payload.customTopicLabel.trim()
        ? [payload.customTopicLabel.trim()]
        : [];
    activity.usesCustomTopic = Boolean(payload.usesCustomTopic);
    activity.durationMinutes = durationMinutes;
    activity.startAt = startAt;
    activity.endAt = endAt;
    activity.resultVisibility = payload.resultVisibility ?? "private";
    activity.questionOrderMode = payload.questionOrderMode ?? "same";
    activity.assessmentMode = activity.type !== "assignment" && payload.assessmentMode === "cbt" ? "cbt" : "standard";
    activity.assessmentFormat = getAssessmentFormat(normalizedQuestions);
    activity.attemptsAllowed = Math.max(1, Math.min(10, Math.floor(Number(payload.attemptsAllowed ?? 1))));
    activity.navigationMode = payload.navigationMode === "linear" ? "linear" : "free";
    activity.exitPolicy = ["warn_record", "confirm_submit", "strict_submit"].includes(payload.exitPolicy) ? payload.exitPolicy : "warn_record";
    activity.randomizeOptions = Boolean(payload.randomizeOptions);
    activity.autoSubmit = payload.autoSubmit !== false;
    activity.passMark = Math.max(0, Math.min(100, Number(payload.passMark ?? 50)));
    activity.instructions = String(payload.instructions ?? "").trim().slice(0, 2000) || undefined;
    activity.deliveryMode = offline.deliveryMode;
    activity.offlineConfiguration = offline.offlineConfiguration;
    activity.offlinePackageVersion = Math.max(1, Number(activity.offlinePackageVersion ?? 1)) + 1;
    activity.accessCode = activity.type !== "assignment" ? String(payload.accessCode ?? "").trim().slice(0, 32) || undefined : undefined;
    activity.questions = normalizedQuestions;
    activity.referenceMaterials = normalizedReferenceMaterials;
    activity.questionCount = questionCount;
    activity.administratorReviewRequired = administratorReviewRequired;
    activity.reviewStatus = administratorReviewRequired ? "pending_review" : "published";
    activity.reviewRequestedAt = administratorReviewRequired ? Date.now() : undefined;
    activity.reviewComment = undefined;
    activity.reviewedAt = undefined;
    activity.reviewerName = undefined;

    Object.keys(store.submissions).forEach((submissionId) => {
      if (store.submissions[submissionId].activityId === activity.id) {
        delete store.submissions[submissionId];
      }
    });

    return buildActivitySummary(store, activity, payload.teacherProfile.id);
  });
}

export async function publishApprovedClassroomActivity(teacherProfile, activityId, appVariant) {
  return mutateStore(async (store) => {
    store.profiles[teacherProfile.id] = normalizeProfileRecord(teacherProfile, appVariant);
    const activity = store.activities[activityId];
    if (!activity) throw Object.assign(new Error("Activity not found."), { statusCode: 404 });
    const classroom = store.classrooms[activity.classId];
    ensureTeacherOwnsClass(classroom, teacherProfile.id);
    if (classroom.appVariant !== appVariant) throw Object.assign(new Error("This activity belongs to another Quiks variant."), { statusCode: 403 });
    if (!activity.administratorReviewRequired || activity.reviewStatus !== "approved") {
      throw Object.assign(new Error("The school administrator must approve this activity before the teacher can publish it."), { statusCode: 409 });
    }
    activity.reviewStatus = "published";
    activity.publishedAt = Date.now();
    return buildActivitySummary(store, activity, teacherProfile.id);
  });
}

export async function exportOfflineExamPackages(teacherProfile, activityId, appVariant, options = {}) {
  return mutateStore(async (store) => {
    store.profiles[teacherProfile.id] = normalizeProfileRecord(teacherProfile, appVariant);
    const activity = store.activities[activityId];
    if (!activity) throw Object.assign(new Error("Activity not found."), { statusCode: 404 });
    const classroom = store.classrooms[activity.classId];
    ensureTeacherOwnsClass(classroom, teacherProfile.id);
    if (classroom.appVariant !== appVariant) throw new Error("This examination belongs to another Quiks variant.");
    return createOfflineExamPackages({ activity, classroom: { ...classroom, name: classroom.className }, ...options });
  });
}

export async function listActivitiesForProfile(profile, appVariant) {
  return mutateStore(async (store) => {
    store.profiles[profile.id] = normalizeProfileRecord(profile, appVariant);

    const classIds = new Set(
      Object.values(store.memberships)
        .filter((membership) => membership.profileId === profile.id && membership.status === "active")
        .map((membership) => membership.classId)
    );

    return Object.values(store.activities)
      .filter((activity) => classIds.has(activity.classId))
      .filter((activity) => store.classrooms[activity.classId]?.appVariant === appVariant && sameSchool(store.classrooms[activity.classId], profile))
      .filter((activity) => !activity.externalResultEntry || activity.teacherProfileId === profile.id)
      .filter((activity) => activity.teacherProfileId === profile.id || (activity.reviewStatus ?? "published") === "published")
      .sort((left, right) => right.createdAt - left.createdAt)
      .map((activity) => buildActivitySummary(store, activity, profile.id));
  });
}

export async function getActivityDetails(profile, activityId, appVariant, accessCode) {
  return mutateStore(async (store) => {
    store.profiles[profile.id] = normalizeProfileRecord(profile, appVariant);
    const activity = store.activities[activityId];
    if (!activity) {
      throw new Error("Activity not found.");
    }

    const classroom = store.classrooms[activity.classId];
    if (!classroom) {
      throw new Error("Class not found for this activity.");
    }

    const membership = getActiveMembership(store, activity.classId, profile.id);
    const isTeacher = classroom.teacherProfileId === profile.id;
    if (!isTeacher && (activity.reviewStatus ?? "published") !== "published") {
      throw Object.assign(new Error("This activity is awaiting school administrator review and is not available to students yet."), { statusCode: 403 });
    }
    if (activity.externalResultEntry && !isTeacher) {
      throw Object.assign(new Error("This result was entered by your teacher and is not an activity to attempt."), { statusCode: 403 });
    }
    if (!membership && !isTeacher) {
      throw new Error("This profile is not part of the class.");
    }
    if (!isTeacher && activity.accessCode && String(accessCode ?? "").trim() !== activity.accessCode) {
      throw new Error("Enter the correct CBT access code to open this test.");
    }

    const questions = isTeacher ? activity.questions : getOrderedQuestionsForStudent(activity, profile.id);
    const submissions = getActivitySubmissions(store, activity.id).map(buildSubmissionSummary);
    const absentSummaries = buildAbsentSummaries(store, activity);
    const ownAbsentSummary = buildAbsentSummaryForProfile(store, activity, profile.id);
    const visibleSubmissions = isTeacher
      ? [...submissions, ...absentSummaries]
      : activity.resultVisibility === "public"
        ? [...submissions, ...absentSummaries]
        : ownAbsentSummary
          ? [...submissions.filter((submission) => submission.profileId === profile.id), ownAbsentSummary]
          : submissions.filter((submission) => submission.profileId === profile.id);
    const submissionDetails = isTeacher
      ? getActivitySubmissions(store, activity.id).map((submission) => buildSubmissionDetail(
          activity,
          submission,
          Object.values(store.activitySecurityEvents ?? {}).filter(
            (event) => event.activityId === activity.id && event.profileId === submission.profileId
          )
        ))
      : undefined;

    return {
      activity: buildActivitySummary(store, activity, profile.id),
      questions,
      className: classroom.className,
      teacherName: classroom.teacherName,
      submissions: visibleSubmissions,
      submissionDetails,
      referenceMaterials: cloneValue(activity.referenceMaterials ?? []),
    };
  });
}

export async function submitActivity(profile, activityId, submissionPayload, appVariant) {
  return mutateStore(async (store) => {
    if (!Number.isFinite(submissionPayload.timeTakenSeconds) || submissionPayload.timeTakenSeconds < 0) {
      throw Object.assign(new Error("The submitted study time is invalid."), { statusCode: 400 });
    }
    store.profiles[profile.id] = normalizeProfileRecord(profile, appVariant);
    const activity = store.activities[activityId];
    if (!activity) {
      throw new Error("Activity not found.");
    }

    if (activity.externalResultEntry) {
      throw Object.assign(new Error("This result was entered by your teacher and is not an activity to attempt."), { statusCode: 403 });
    }

    if ((activity.reviewStatus ?? "published") !== "published") {
      throw Object.assign(new Error("This activity is awaiting school administrator approval and cannot be submitted yet."), { statusCode: 403 });
    }

    if (getClassStatus(activity) === "closed") {
      throw new Error(`This ${activity.type} is already closed.`);
    }

    if (getClassStatus(activity) === "scheduled") {
      throw new Error(`This ${activity.type} has not started yet.`);
    }

    const membership = getActiveMembership(store, activity.classId, profile.id);
    if (!membership || membership.role !== "student") {
      throw new Error(`Only active students can submit this ${activity.type}.`);
    }

    const attempts = getActivitySubmissions(store, activityId).filter((submission) => submission.profileId === profile.id);
    const attemptsAllowed = Math.max(1, Number(activity.attemptsAllowed ?? 1));
    if (attempts.length >= attemptsAllowed) {
      throw new Error(`All ${attemptsAllowed} permitted attempt${attemptsAllowed === 1 ? "" : "s"} have been used.`);
    }

    const activityQuestions = Array.isArray(activity.questions) ? activity.questions : [];
    let answers;
    let correctAnswers;
    let pointsAwarded;
    let totalPoints;
    let gradingStatus;
    let score;
    if (activityQuestions.length === 0 && Number.isFinite(submissionPayload.score)) {
      // Backward compatibility for pre-upgrade records that did not persist their questions.
      answers = [];
      correctAnswers = Math.max(0, Math.floor(Number(submissionPayload.correctAnswers ?? 0)));
      totalPoints = Math.max(1, Math.floor(Number(submissionPayload.totalQuestions ?? 1)));
      pointsAwarded = Math.max(0, Math.min(totalPoints, totalPoints * Number(submissionPayload.score) / 100));
      score = Math.max(0, Math.min(100, Number(submissionPayload.score)));
      gradingStatus = "finalized";
    } else {
      if (!Array.isArray(submissionPayload.answers)) {
        throw Object.assign(new Error("Submit the answers for server-side marking."), { statusCode: 400 });
      }
      const validQuestionIds = new Set(activityQuestions.map((question) => question.id));
      const seen = new Set();
      answers = submissionPayload.answers.map((entry) => {
        const questionId = String(entry?.questionId ?? "").trim();
        if (!validQuestionIds.has(questionId) || seen.has(questionId)) {
          throw Object.assign(new Error("The submitted answers do not match this activity."), { statusCode: 400 });
        }
        seen.add(questionId);
        return { questionId, answer: String(entry?.answer ?? "").trim().slice(0, 50_000) };
      });
      const answerByQuestion = new Map(answers.map((entry) => [entry.questionId, entry.answer]));
      const objectiveQuestions = activityQuestions.filter((question) => getQuestionType(question) === "objective");
      const writtenQuestions = activityQuestions.filter((question) => getQuestionType(question) === "written");
      correctAnswers = objectiveQuestions.filter((question) => answerByQuestion.get(question.id) === question.answer).length;
      totalPoints = activityQuestions.reduce((sum, question) => sum + getQuestionPoints(question), 0);
      pointsAwarded = objectiveQuestions.reduce(
        (sum, question) => sum + (answerByQuestion.get(question.id) === question.answer ? getQuestionPoints(question) : 0),
        0
      );
      gradingStatus = writtenQuestions.length > 0 ? "awaiting_marking" : "finalized";
      score = Math.round(pointsAwarded / totalPoints * 10_000) / 100;
    }

    const submissionId = randomUUID();
    if (submissionPayload.autoSubmitted && submissionPayload.exitReason && submissionPayload.exitReason !== "time_expired") {
      const reason = String(submissionPayload.exitReason);
      const eventType = reason.includes("background") ? "app_background" : reason.includes("tab_hidden") ? "tab_hidden" : "exit_attempt";
      const eventId = `auto-submit-${submissionId}`;
      store.activitySecurityEvents[eventId] = { eventId, activityId, profileId: profile.id, eventType, occurredAt: Date.now() };
    }
    const relatedSecurityEvents = Object.values(store.activitySecurityEvents ?? {}).filter(
      (event) => event.activityId === activityId && event.profileId === profile.id
    );
    store.submissions[submissionId] = {
      submissionId,
      activityId,
      profileId: profile.id,
      studentName: profile.name,
      quiksId: profile.quiksId,
      score,
      provisionalScore: gradingStatus === "awaiting_marking" ? score : undefined,
      gradingStatus,
      pointsAwarded,
      totalPoints,
      answers,
      writtenGrades: [],
      correctAnswers,
      totalQuestions: activityQuestions.length || Math.max(1, Number(submissionPayload.totalQuestions ?? 1)),
      timeTakenSeconds: submissionPayload.timeTakenSeconds,
      submittedAt: Date.now(),
      attemptNumber: attempts.length + 1,
      autoSubmitted: Boolean(submissionPayload.autoSubmitted),
      exitReason: String(submissionPayload.exitReason ?? "").trim().slice(0, 160) || undefined,
      securityEventCount: relatedSecurityEvents.length,
      scoreSource: activityQuestions.length ? "server_calculated" : "legacy_client_reported",
    };
    return {
      activity: buildActivitySummary(store, activity, profile.id),
      submission: buildSubmissionSummary(store.submissions[submissionId]),
    };
  });
}

export async function recordActivitySecurityEvent(profile, activityId, event, appVariant) {
  return mutateStore(async (store) => {
    store.profiles[profile.id] = normalizeProfileRecord(profile, appVariant);
    const activity = store.activities[activityId];
    if (!activity) throw Object.assign(new Error("Activity not found."), { statusCode: 404 });
    const membership = getActiveMembership(store, activity.classId, profile.id);
    if (!membership || membership.role !== "student") throw Object.assign(new Error("Only an active student can record this event."), { statusCode: 403 });
    const eventId = String(event?.eventId ?? randomUUID()).trim().slice(0, 160);
    if (!store.activitySecurityEvents[eventId]) {
      const eventType = ["exit_attempt", "app_background", "tab_hidden"].includes(event?.eventType) ? event.eventType : "exit_attempt";
      store.activitySecurityEvents[eventId] = {
        eventId, activityId, profileId: profile.id, eventType,
        occurredAt: Number.isFinite(Number(event?.occurredAt)) ? Number(event.occurredAt) : Date.now(),
      };
    }
    return { event: cloneValue(store.activitySecurityEvents[eventId]) };
  });
}

export async function gradeActivitySubmission(teacherProfile, activityId, submissionId, payload, appVariant) {
  return mutateStore(async (store) => {
    store.profiles[teacherProfile.id] = normalizeProfileRecord(teacherProfile, appVariant);
    const activity = store.activities[activityId];
    if (!activity) throw Object.assign(new Error("Activity not found."), { statusCode: 404 });
    ensureTeacherOwnsClass(store.classrooms[activity.classId], teacherProfile.id);
    const submission = store.submissions[submissionId];
    if (!submission || submission.activityId !== activityId) throw Object.assign(new Error("Submission not found."), { statusCode: 404 });
    const writtenQuestions = activity.questions.filter((question) => getQuestionType(question) === "written");
    if (writtenQuestions.length === 0) throw Object.assign(new Error("This activity has no written responses to mark."), { statusCode: 400 });
    if (!Array.isArray(payload.grades)) throw Object.assign(new Error("Written marks are required."), { statusCode: 400 });
    const gradeByQuestion = new Map(payload.grades.map((grade) => [String(grade.questionId), grade]));
    const writtenGrades = writtenQuestions.map((question) => {
      const grade = gradeByQuestion.get(question.id);
      const awardedPoints = Number(grade?.awardedPoints);
      const maximum = getQuestionPoints(question);
      if (!Number.isFinite(awardedPoints) || awardedPoints < 0 || awardedPoints > maximum) {
        throw Object.assign(new Error(`Enter a mark between 0 and ${maximum} for every written question.`), { statusCode: 400 });
      }
      return {
        questionId: question.id,
        awardedPoints: Math.round(awardedPoints * 100) / 100,
        feedback: String(grade?.feedback ?? "").trim().slice(0, 2000) || undefined,
      };
    });
    const answerByQuestion = new Map((submission.answers ?? []).map((entry) => [entry.questionId, entry.answer]));
    const objectivePoints = activity.questions
      .filter((question) => getQuestionType(question) === "objective")
      .reduce((sum, question) => sum + (answerByQuestion.get(question.id) === question.answer ? getQuestionPoints(question) : 0), 0);
    submission.writtenGrades = writtenGrades;
    submission.pointsAwarded = objectivePoints + writtenGrades.reduce((sum, grade) => sum + grade.awardedPoints, 0);
    submission.totalPoints = activity.questions.reduce((sum, question) => sum + getQuestionPoints(question), 0);
    submission.score = Math.round(submission.pointsAwarded / submission.totalPoints * 10_000) / 100;
    submission.gradingStatus = "finalized";
    submission.provisionalScore = undefined;
    submission.teacherFeedback = String(payload.teacherFeedback ?? "").trim().slice(0, 4000) || undefined;
    submission.markedAt = Date.now();
    submission.markedBy = teacherProfile.id;
    // A changed mark must be deliberately re-submitted by the teacher before
    // it replaces the snapshot already visible to School Administration.
    delete submission.schoolPublishedAt;
    delete submission.schoolPublishedBy;
    return { submission: buildSubmissionDetail(activity, submission, Object.values(store.activitySecurityEvents ?? {}).filter((event) => event.activityId === activityId && event.profileId === submission.profileId)) };
  });
}

export async function publishActivityResultsToSchool(teacherProfile, activityId, appVariant) {
  return mutateStore(async (store) => {
    store.profiles[teacherProfile.id] = normalizeProfileRecord(teacherProfile, appVariant);
    const activity = store.activities[activityId];
    if (!activity) throw Object.assign(new Error("Activity not found."), { statusCode: 404 });
    const classroom = store.classrooms[activity.classId];
    ensureTeacherOwnsClass(classroom, teacherProfile.id);
    if (!classroom?.schoolId || !teacherProfile.schoolId || classroom.schoolId !== teacherProfile.schoolId) {
      throw Object.assign(new Error("Link this classroom to your school before submitting its results."), { statusCode: 400 });
    }
    const submissions = getActivitySubmissions(store, activityId);
    if (!submissions.length) throw Object.assign(new Error("No student results are available to submit."), { statusCode: 400 });
    const awaitingMarking = submissions.filter((submission) => submission.gradingStatus === "awaiting_marking");
    if (awaitingMarking.length) {
      throw Object.assign(new Error(`Mark all written answers first. ${awaitingMarking.length} submission${awaitingMarking.length === 1 ? " is" : "s are"} still awaiting marking.`), { statusCode: 409 });
    }
    const publishedAt = Date.now();
    activity.schoolResultsPublishedAt = publishedAt;
    activity.schoolResultsPublishedBy = teacherProfile.id;
    submissions.forEach((submission) => {
      submission.schoolPublishedAt = publishedAt;
      submission.schoolPublishedBy = teacherProfile.id;
      captureSchoolResult(store, submission);
    });
    return {
      activity: buildActivitySummary(store, activity, teacherProfile.id),
      publishedCount: submissions.length,
      publishedAt,
    };
  });
}

export async function schoolResultsOperation(operation, scope, payload) {
  return mutateStore((store) => processSchoolResults(store, operation, scope, payload));
}

export async function schoolClassroomsOperation(action, scope, payload) {
  return mutateStore(store => schoolClassroomOperation(store, action, scope, payload));
}

export async function manageTeacherSchoolClass(action, actor, payload) {
  return mutateStore(store => {
    const classroom = teacherSchoolClassOperation(store, action, actor, payload);
    store.profiles[actor.id] = normalizeProfileRecord(actor, payload.appVariant);
    return { classroom: buildClassroomSummary(store, classroom) };
  });
}
