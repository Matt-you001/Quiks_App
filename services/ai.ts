import Constants from "expo-constants";
import { appVariant } from "../lib/app-variant";
import { getFirebaseIdToken } from "../lib/firebase";
import { getLanguageLabel, getLanguagePromptLabel, normalizeLanguage } from "../lib/i18n";
import { getLocalQuestions } from "../lib/question-bank";
import { filterDiverseQuestions } from "../lib/question-diversity";
import type { SchoolResultFilters, SchoolResultsResponse, SchoolReport, SchoolReportEdit, SchoolReportCommentDraft, SchoolReportTemplate, SchoolReportTemplateCollection } from "../types/school-results";
import type {
  BreatherContent,
  BreatherRequest,
  AccountSubscriptionStatusRequest,
  AccountSubscriptionStatusResponse,
  ClassroomActivityCreateRequest,
  ClassroomActivityCreateResponse,
  ClassroomActivityDeleteRequest,
  ClassroomActivityDetailsRequest,
  ClassroomActivityDetailsResponse,
  ClassroomActivityDuplicateRequest,
  ClassroomActivityListRequest,
  ClassroomActivityListResponse,
  ClassroomExternalResultsCreateRequest,
  ClassroomExternalResultsCreateResponse,
  ClassroomActivityUpdateRequest,
  ClassroomActivitySubmitRequest,
  ClassroomActivitySubmitResponse,
  ClassroomActivitySecurityEventRequest,
  ClassroomActivityGradeRequest,
  ClassroomSubmissionDetail,
  ClassroomClassCreateRequest,
  ClassroomClassCreateResponse,
  ClassroomClassDeleteRequest,
  ClassroomClassDetailsRequest,
  ClassroomClassDetailsResponse,
  ClassroomClassListRequest,
  ClassroomClassListResponse,
  ClassroomClassMemberRemoveRequest,
  ClassroomClassUpdateRequest,
  ClassroomInviteStudentRequest,
  ClassroomInviteLinkAcceptRequest,
  ClassroomJoinClassRequest,
  ClassroomMembershipDecisionRequest,
  ClassroomMembershipMutationResponse,
  ClassroomDeleteResponse,
  ClassroomLessonNoteAttachmentRequest,
  ClassroomLessonNoteAttachmentResponse,
  LessonNoteAttachmentInput,
  UserProfile,
  ClassroomLessonNoteCreateRequest,
  ClassroomLessonNoteDeleteRequest,
  ClassroomLessonNoteListRequest,
  ClassroomLessonNoteListResponse,
  ClassroomLessonNoteMutationResponse,
  ClassroomLessonNoteActivityCreateRequest,
  ClassroomLessonNoteActivityCreateResponse,
  ClassroomLessonNoteActivityCandidateRequest,
  ClassroomLessonNoteActivityCandidateResponse,
  ClassroomLessonNoteRefineRequest,
  ClassroomLessonNoteRefineResponse,
  ClassroomLessonNoteUpdateRequest,
  ClassroomChatListRequest,
  ClassroomChatListResponse,
  ClassroomChatSendRequest,
  ClassroomChatSendResponse,
  ClassroomProfileSyncRequest,
  ClassroomQuestionCandidateRequest,
  ClassroomQuestionCandidateResponse,
  CompetitionJoinRequest,
  CompetitionJoinResponse,
  CompetitionChallengeAcceptRequest,
  CompetitionChallengeAcceptResponse,
  CompetitionChampionshipEnterRequest,
  CompetitionChampionshipEnterResponse,
  CompetitionChampionshipInterestRequest,
  CompetitionChampionshipInterestResponse,
  CompetitionChallengeCreatorDecisionRequest,
  CompetitionChallengeCreatorDecisionResponse,
  CompetitionChatSendRequest,
  CompetitionChatSendResponse,
  CompetitionChallengeCreateRequest,
  CompetitionChallengeCreateResponse,
  CompetitionChallengeListRequest,
  CompetitionChallengeListResponse,
  CompetitionLeaderboardRequest,
  CompetitionLeaderboardResponse,
  CompetitionRematchAcceptRequest,
  CompetitionRematchRequest,
  CompetitionRematchResponse,
  CompetitionRematchStatusRequest,
  CompetitionChallengeStatusRequest,
  CompetitionChallengeStatusResponse,
  CompetitionProgressUpdateRequest,
  CompetitionProgressUpdateResponse,
  CompetitionStatusRequest,
  CompetitionStatusResponse,
  CompetitionSubmitRequest,
  CompetitionSubmitResponse,
  GroupCompetitionCreateRequest,
  GroupCompetitionJoinRequest,
  GroupCompetitionResponse,
  GroupCompetitionStatusRequest,
  CoachPlanRequest,
  PushTokenRegisterRequest,
  PushTokenRegisterResponse,
  PaddleSubscriptionSyncRequest,
  SchoolCreateRequest,
  SchoolCreateResponse,
  SchoolDetailsResponse,
  SchoolEnrolRequest,
  SchoolEnrolResponse,
  SchoolInviteRequest,
  SchoolInviteResponse,
  SchoolIdentityResponse,
  SchoolMembershipListResponse,
  SchoolMembershipStatusUpdateRequest,
  SchoolOwnerDashboardResponse,
  OwnerIssuedIndividualLicenceCreateRequest,
  OwnerIssuedIndividualLicenceCreateResponse,
  SchoolOwnerLicenceUpdateRequest,
  SchoolProfileFieldsUpdateRequest,
  SchoolPublicDetails,
  SchoolAdministrationSummary,
  SchoolAdministrationSettings,
  SchoolAdministrationModuleCode,
  FeedbackRequest,
  LearningLesson,
  LearningLessonRequest,
  LearningHubQuestionRequest,
  PastQuestionSearchResponse,
  PastQuestionSubmitRequest,
  PastQuestionSubmitResponse,
  Question,
  QuestionRequest,
  QuestionResponse,
} from "../types/app";

const extra = ({
  ...(Constants.expoConfig?.extra ?? {}),
  ...(((Constants as unknown as { manifest?: { extra?: Record<string, string | undefined> } }).manifest?.extra ?? {})),
  ...(
    (
      Constants as unknown as {
        manifest2?: {
          extra?: {
            expoClient?: {
              extra?: Record<string, string | undefined>;
            };
          };
        };
      }
    ).manifest2?.extra?.expoClient?.extra ?? {}
  ),
} as Record<string, string | undefined>);
const apiUrl = process.env.EXPO_PUBLIC_AI_API_URL ?? extra.EXPO_PUBLIC_AI_API_URL;
const apiKey = process.env.EXPO_PUBLIC_AI_API_KEY ?? extra.EXPO_PUBLIC_AI_API_KEY;
const aiMode = process.env.EXPO_PUBLIC_AI_MODE ?? extra.EXPO_PUBLIC_AI_MODE ?? "demo";
const geminiApiKey = process.env.EXPO_PUBLIC_GEMINI_API_KEY ?? extra.EXPO_PUBLIC_GEMINI_API_KEY;
const geminiModel = process.env.EXPO_PUBLIC_GEMINI_MODEL ?? extra.EXPO_PUBLIC_GEMINI_MODEL ?? "gemini-2.5-flash";
const geminiVerifierModel =
  process.env.EXPO_PUBLIC_GEMINI_VERIFIER_MODEL ?? extra.EXPO_PUBLIC_GEMINI_VERIFIER_MODEL ?? geminiModel;

function describeDifficultyRigour(request: QuestionRequest) {
  if (request.difficulty === "Beginner") {
    return [
      "Beginner does not mean childish or below the learner's class band.",
      "It means accessible entry-level questions for this exact variant, grade, and level.",
      "Use foundational concepts, but keep the content firmly inside the correct academic stage.",
    ].join(" ");
  }

  if (request.difficulty === "Intermediate") {
    return [
      "Intermediate should require solid understanding, correct terminology, and multi-step reasoning typical of this class band.",
      "Questions should feel like normal in-class assessments for this learner stage, not revision for younger students.",
    ].join(" ");
  }

  if (request.difficulty === "Advanced") {
    return [
      "Advanced should be demanding for this exact learner stage.",
      "Use deeper application, interpretation, and less obvious answer choices.",
      "The questions should feel like stronger school or university assessments, not introductory drills.",
    ].join(" ");
  }

  return [
    "Expert should represent the highest challenge inside this learner band.",
    "Use rigorous reasoning, strong distractors, and higher-order application while staying inside the official subject or course scope for this variant, grade, and level.",
    "Do not simplify the content into lower-stage material.",
  ].join(" ");
}

function describeAcademicStage(request: QuestionRequest) {
  const focusLabel =
    request.focusMode === "topic"
      ? request.topicLabel ?? request.topicId ?? "selected topic"
      : `general ${request.subject.name} coverage`;

  if (appVariant.id === "children") {
    return [
      `This learner is in ${request.grade}, which should be treated as a real primary-school class level for ages roughly 5 to 12.`,
      `Level ${request.level} means progression depth inside the class, not a random difficulty jump.`,
      "Use concrete, school-appropriate examples, short wording, and clear single-skill or two-step reasoning.",
      "Do not generate secondary-school or university-style abstraction unless the class level truly supports it.",
      `The set should feel like authentic primary-school ${request.subject.name.toLowerCase()} practice focused on ${focusLabel.toLowerCase()}.`,
    ].join(" ");
  }

  if (appVariant.id === "teens") {
    return [
      `This learner is in ${request.grade}, which should be treated as a real secondary-school or college class level for ages roughly 11 to 20.`,
      `Level ${request.level} means progression depth within that class and should reflect increasingly stronger WAEC/NECO/JAMB-style reasoning where appropriate.`,
      "Use authentic school-subject language, stronger interpretation, and multi-step problem solving suited to junior or senior secondary learners.",
      "Do not simplify the content down to primary-school level, and do not jump to specialized university framing unless the subject naturally demands it.",
      `The set should feel like credible secondary-school ${request.subject.name.toLowerCase()} work focused on ${focusLabel.toLowerCase()}.`,
    ].join(" ");
  }

  return [
    "This learner is in the University band and should receive true tertiary-level course content.",
    `For Quiks Advance, treat ${request.subject.name} as a university course, not a school subject.`,
    `Level ${request.level} means course progression depth: Level 1 should feel like first-year university foundations, while higher levels should show more abstraction, formalism, application, and analytical reasoning.`,
    "Use correct academic terminology, concept-based reasoning, and realistic undergraduate question styles.",
    "Do not downgrade Mathematics, Law, Engineering, Medicine, Management Studies, or any other course to primary- or secondary-school material.",
    `The set should feel like authentic introductory or intermediate university ${request.subject.name.toLowerCase()} work focused on ${focusLabel.toLowerCase()}.`,
  ].join(" ");
}

function describeGeneralCoverage(request: QuestionRequest) {
  if (request.focusMode === "topic" || request.subject.topics.length === 0) return null;
  const distinctTopicCount = Math.min(request.subject.topics.length, request.questionCount);
  const availableTopics = request.subject.topics
    .map((topic) => `${topic.label} (${topic.description})`)
    .join("; ");

  return `General coverage plan: Cover every available curriculum topic at least once when the requested question count permits. This set must contain ${distinctTopicCount} distinct topic areas, distribute remaining questions as evenly as possible, alternate topic areas throughout the returned order, and do not give one topic primary emphasis. If there are more topics than questions, vary the selected topic subset between sessions. Available topics: ${availableTopics}.`;
}

function buildPromptLines(request: QuestionRequest) {
  const language = normalizeLanguage(request.profile?.language);
  return [
    `Subject/Course: ${request.subject.name}`,
    `Grade/Band: ${request.grade}`,
    `Difficulty: ${request.difficulty}`,
    `Mode: ${request.mode}`,
    `Level: ${request.level}`,
    `Question focus: ${request.focusMode === "topic" ? `Topic only (${request.topicLabel ?? request.topicId ?? "selected topic"})` : "General mixed practice"}`,
    `Question count: ${request.questionCount}`,
    `App audience: ${appVariant.appName} (${appVariant.audienceLabel})`,
    `Learner language: ${getLanguagePromptLabel(language)}`,
    `Learner target exam: ${request.profile?.targetExam ?? "General study"}`,
    ...(request.recentQuestionPrompts?.length ? [
      "Do not repeat or lightly reword any recent question below. Use different examples, source words, scenarios, calculations, and sub-skills.",
      `Recent questions to avoid:\n${request.recentQuestionPrompts.slice(0, 60).map((prompt, index) => `${index + 1}. ${prompt}`).join("\n")}`,
    ] : []),
    `Subject guidance: ${request.subject.aiPromptHint}`,
    `Variant guidance: ${appVariant.aiGuidance}`,
    `Academic stage guidance: ${describeAcademicStage(request)}`,
    `Difficulty rigour guidance: ${describeDifficultyRigour(request)}`,
    describeGeneralCoverage(request) ?? "",
    request.focusMode === "topic"
      ? "Generate questions only from the selected topic. Do not mix unrelated topics into this set."
      : "Use a balanced mix of topics within the subject or course. Do not repeat one narrow skill throughout a General session.",
    "Treat the provided grade/band and level as mandatory signals for academic standard.",
    "Treat the selected difficulty as a mandatory signal for reasoning depth inside that academic stage.",
    "The questions must match the real reasoning level expected for that class, band, level, difficulty, and app variant.",
    "Avoid generic filler, placeholders, or over-simplified questions that belong to a lower academic stage.",
    "Never answer a teens or university request with primary-school style content.",
    `Write all question prompts, answer options, and explanations in ${getLanguagePromptLabel(language)}.`,
  ].filter(Boolean);
}

async function postJson<TRequest, TResponse>(path: string, body: TRequest): Promise<TResponse> {
  if (!apiUrl) {
    throw new Error("AI API URL is not configured.");
  }

  const firebaseIdToken = await getFirebaseIdToken();
  const response = await fetch(`${apiUrl.replace(/\/$/, "")}${path}`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(apiKey ? { Authorization: `Bearer ${apiKey}` } : {}),
      ...(firebaseIdToken ? { "X-Firebase-ID-Token": firebaseIdToken } : {}),
    },
    body: JSON.stringify(body),
  });

  if (!response.ok) {
    let backendMessage = "";

    try {
      const contentType = response.headers.get("content-type") ?? "";
      if (contentType.includes("application/json")) {
        const payload = (await response.json()) as { error?: string; message?: string };
        backendMessage = payload.error ?? payload.message ?? "";
      } else {
        backendMessage = (await response.text()).trim();
      }
    } catch {
      backendMessage = "";
    }

    throw new Error(backendMessage || `Request failed with status ${response.status}`);
  }

  return (await response.json()) as TResponse;
}

export async function getSchoolPublicDetails(code: string): Promise<SchoolPublicDetails> {
  return postJson("/school/public", { code });
}

export async function getSchoolMemberships(): Promise<SchoolMembershipListResponse> {
  return postJson("/school/memberships", {});
}

export async function getSchoolIdentity(): Promise<SchoolIdentityResponse> {
  return postJson("/school/identity", { appVariant: appVariant.id });
}

export async function enrolInSchool(request: SchoolEnrolRequest): Promise<SchoolEnrolResponse> {
  return postJson("/school/enrol", withVariantMeta(request));
}

export async function getSchoolAdminDetails(schoolId: string): Promise<SchoolDetailsResponse> {
  return postJson("/school/admin/details", { schoolId });
}

export function getSchoolResults(schoolId: string, filters: SchoolResultFilters, page = 1): Promise<SchoolResultsResponse> {
  return postJson("/school/admin/results/list", { schoolId, filters, page });
}
export function getSchoolReports(schoolId: string): Promise<{ reports: SchoolReport[] }> {
  return postJson("/school/admin/results/reports", { schoolId });
}
export function createSchoolReport(schoolId: string, studentMembershipId: string, title: string, filters: SchoolResultFilters): Promise<{ report: SchoolReport }> {
  return postJson("/school/admin/results/create", { schoolId, studentMembershipId, title, filters });
}
export function editSchoolReport(schoolId: string, edit: SchoolReportEdit): Promise<{ report: SchoolReport }> {
  return postJson("/school/admin/results/update", { schoolId, ...edit });
}
export function getSchoolResultVisibility(schoolId: string): Promise<{ mode: import("../types/school-results").SchoolResultVisibility }> {
  return postJson("/school/admin/results/visibility", { schoolId });
}
export function updateSchoolResultVisibility(schoolId: string, mode: import("../types/school-results").SchoolResultVisibility): ReturnType<typeof getSchoolResultVisibility> {
  return postJson("/school/admin/results/visibility-update", { schoolId, mode });
}
export function releaseSchoolResults(schoolId: string, from: number, to: number): Promise<{ releasedCount: number; studentCount: number }> {
  return postJson("/school/admin/results/release-results", { schoolId, from, to, confirm: true });
}
export function getStudentSchoolResults(schoolId: string, page = 1): Promise<import("../types/school-results").StudentSchoolResults> {
  return postJson("/school/student/results", { schoolId, page });
}
export function getStudentSchoolReport(schoolId: string, reportId: string): Promise<{ report: import("../types/school-results").StudentSchoolReport }> {
  return postJson("/school/student/results", { schoolId, reportId });
}
export function publishSchoolReport(schoolId: string, report: SchoolReport): Promise<{ report: SchoolReport }> {
  return postJson("/school/admin/results/publish", { schoolId, reportId: report.reportId, revision: report.revision, confirm: true });
}
export function approveSchoolReport(schoolId: string, report: SchoolReport): Promise<{ report: SchoolReport }> {
  return postJson("/school/admin/results/approve", { schoolId, reportId: report.reportId, revision: report.revision, reviewed: true });
}
export function sendSchoolReport(schoolId: string, report: SchoolReport): Promise<{ report: SchoolReport }> {
  return postJson("/school/admin/results/send", { schoolId, reportId: report.reportId, revision: report.revision, confirm: true });
}
export function exportSchoolReport(schoolId: string, reportId: string): Promise<{ filename: string; csv: string }> {
  return postJson("/school/admin/results/export", { schoolId, reportId });
}
export function getSchoolReportTemplate(schoolId: string): Promise<SchoolReportTemplateCollection> {
  return postJson("/school/admin/results/template", { schoolId });
}
export function updateSchoolReportTemplate(schoolId: string, template: SchoolReportTemplate): Promise<SchoolReportTemplateCollection> {
  return postJson("/school/admin/results/template-update", { schoolId, template });
}
export function regenerateSchoolReportComment(schoolId: string, reportId: string): Promise<SchoolReportCommentDraft> {
  return postJson("/school/admin/results/regenerate-comment", { schoolId, reportId });
}

export async function updateSchoolProfileFields(request: SchoolProfileFieldsUpdateRequest): Promise<SchoolDetailsResponse> {
  return postJson("/school/admin/profile-fields", request);
}

export async function inviteSchoolMember(request: SchoolInviteRequest): Promise<SchoolInviteResponse> {
  return postJson("/school/admin/invite", request);
}

export async function updateSchoolMembershipStatus(request: SchoolMembershipStatusUpdateRequest): Promise<SchoolDetailsResponse["memberships"][number]> {
  return postJson("/school/admin/membership/status", request);
}

export async function updateSchoolMembershipRole(request: { schoolId: string; membershipId: string; role: import("../types/app").SchoolMemberRole }): Promise<SchoolDetailsResponse["memberships"][number]> {
  return postJson("/school/admin/membership/role", request);
}

export async function getSchoolOwnerDashboard(): Promise<SchoolOwnerDashboardResponse> {
  return postJson("/school/owner/dashboard", {});
}

export async function createSchool(request: SchoolCreateRequest): Promise<SchoolCreateResponse> {
  return postJson("/school/owner/create", request);
}

export function getSchoolAcademicPackages(schoolId: string): Promise<{
  packages: Array<{ code: import("../types/app").SchoolAcademicPackageCode; name: string; description: string }>;
  grants: import("../types/app").SchoolAcademicGrant[];
  school?: import("../types/app").SchoolSummary;
}> {
  return postJson("/school/owner/academic/packages", { schoolId });
}

export function updateSchoolAcademicPackages(request: {
  schoolId: string;
  packages: import("../types/app").SchoolAcademicPackageCode[];
  startsAt: string;
  endsAt: string;
}): ReturnType<typeof getSchoolAcademicPackages> {
  return postJson("/school/owner/academic/packages", { ...request, update: true });
}

export async function createOwnerIssuedIndividualLicence(request: OwnerIssuedIndividualLicenceCreateRequest): Promise<OwnerIssuedIndividualLicenceCreateResponse> {
  return postJson("/school/owner/individual-licence", request);
}

export async function updateSchoolLicence(request: SchoolOwnerLicenceUpdateRequest): Promise<SchoolDetailsResponse["school"]> {
  return postJson("/school/owner/licence", request);
}

export async function updateSchoolRecord(request: import("../types/app").SchoolOwnerRecordUpdateRequest): Promise<SchoolDetailsResponse["school"]> {
  // Keep owner edits on the long-standing licence endpoint so a newly built
  // client can still renew a school while the backend deployment is rolling
  // out. Updated backends also apply the optional name on this endpoint.
  return postJson("/school/owner/licence", {
    schoolId: request.schoolId,
    licence: request.patch.licence,
    name: request.patch.name,
    administratorEmail: request.patch.administratorEmail,
  });
}

export async function archiveSchool(request: { schoolId: string; confirmationName: string }): Promise<{ schoolId: string; archivedAt: number; recordsPreserved: boolean }> {
  return postJson("/school/owner/archive", request);
}

export async function restoreSchool(request: { schoolId: string }): Promise<SchoolDetailsResponse["school"]> {
  return postJson("/school/owner/restore", request);
}

export async function schoolGradeProgression(schoolId: string, request:
  | { action: "get" }
  | { action: "naming"; classNaming: import("../types/app").SchoolClassNaming }
  | { action: "move"; membershipId: string; expectedGrade: string; to: string }
  | { action: "schedule"; session: string; runAt: number; students: import("../types/app").SchoolGradeProgressionCandidate[] }
  | { action: "cancel"; planId: string }
): Promise<import("../types/app").SchoolGradeProgressionState> {
  return postJson("/school/admin/class-progression", { schoolId, ...request });
}

export async function updateSchoolClassNaming(request: { schoolId: string; classNaming: import("../types/app").SchoolClassNaming }): Promise<SchoolDetailsResponse["school"]> {
  return postJson("/school/admin/class-naming", request);
}

export async function updateSchoolCurriculum(request: { schoolId: string; curriculum: string | string[] }): Promise<SchoolDetailsResponse["school"]> {
  return postJson("/school/admin/curriculum", request);
}

export async function getSchoolAdministrationSummary(schoolId: string): Promise<SchoolAdministrationSummary> {
  return postJson("/school/admin/operations/summary", { schoolId });
}

export async function updateSchoolAdministrationSettings(request: {
  schoolId: string;
  collectionSettings: SchoolAdministrationSettings["collectionSettings"];
  transportPricingMode: SchoolAdministrationSettings["transportPricingMode"];
  uniformRoutePriceMinor: number | null;
  currency: string;
  routePrices?: Record<string, number>;
}): Promise<{ settings: SchoolAdministrationSettings }> {
  return postJson("/school/admin/operations/settings-update", request);
}

export async function createSchoolAdministrationPerson(request: {
  schoolId: string;
  personType: "student" | "staff" | "guardian";
  givenName: string;
  familyName: string;
  email?: string;
  phone?: string;
  identifier?: string;
  customFields?: Record<string, unknown>;
}): Promise<{ id: string }> {
  return postJson("/school/admin/operations/person-create", request);
}

export async function archiveSchoolAdministrationPerson(request: { schoolId: string; personId: string }): Promise<{ personId: string; archived: boolean }> {
  return postJson("/school/admin/operations/person-archive", request);
}

export async function createSchoolTransportRoute(request: { schoolId: string; name: string; priceMinor?: number }): Promise<SchoolAdministrationSummary["routes"][number]> {
  return postJson("/school/admin/operations/route-create", request);
}

export async function submitSchoolAttendance(request: {
  schoolId: string;
  date: string;
  sessionLabel?: string;
  records: Array<{ personId: string; status: "present" | "absent" | "late" | "excused"; note?: string }>;
}): Promise<{ sessionId: string; recordCount: number }> {
  return postJson("/school/admin/operations/attendance-submit", request);
}

export async function getSchoolAttendanceDetails(request: { schoolId: string; sessionId: string }): Promise<{
  session: { id: string; attendanceDate: string; sessionLabel: string; createdAt: string };
  records: Array<{ personId: string; givenName: string; familyName: string; status: "present" | "absent" | "late" | "excused"; note: string | null }>;
}> {
  return postJson("/school/admin/operations/attendance-details", request);
}

export async function amendSchoolAttendance(request: {
  schoolId: string;
  sessionId: string;
  personId: string;
  status: "present" | "absent" | "late" | "excused";
  reason: string;
}): Promise<{ sessionId: string; personId: string; status: string }> {
  return postJson("/school/admin/operations/attendance-amend", request);
}

export async function createSchoolLessonPlan(request: {
  schoolId: string;
  teacherMembershipId: string;
  subject: string;
  title: string;
  notes?: string;
}): Promise<{ id: string }> {
  return postJson("/school/admin/operations/lesson-plan-create", request);
}

export async function createSchoolStaffReport(request: {
  schoolId: string;
  staffPersonId: string;
  authorMembershipId: string;
  reportType: string;
  notes?: string;
}): Promise<{ id: string }> {
  return postJson("/school/admin/operations/staff-report-create", request);
}

export async function createSchoolVehicle(request: { schoolId: string; registrationNumber: string; capacity: number }): Promise<{ id: string }> {
  return postJson("/school/admin/operations/vehicle-create", request);
}

export async function createSchoolTransportAssignment(request: { schoolId: string; routeId: string; vehicleId?: string; personId: string; startsOn: string }): Promise<{ id: string }> {
  return postJson("/school/admin/operations/transport-assignment-create", request);
}

export async function createSchoolTimetable(request: { schoolId: string; name: string; timetableType: "lesson" | "exam" }): Promise<{ id: string }> {
  return postJson("/school/admin/operations/timetable-create", request);
}

export async function createSchoolTimetableEntry(request: { schoolId: string; timetableId: string; subject?: string; title: string; startsAt: string; endsAt: string; location?: string }): Promise<{ id: string }> {
  return postJson("/school/admin/operations/timetable-entry-create", request);
}

export async function generateSchoolLessonTimetable(request: import("../types/app").SchoolLessonTimetableCreateRequest): Promise<{ id: string }> {
  return postJson("/school/admin/operations/lesson-timetable-generate", request);
}

export async function updateSchoolLessonTimetable(request: { schoolId: string; timetableId: string; plan: import("../types/app").SchoolLessonTimetablePlan }): Promise<{ id: string }> {
  return postJson("/school/admin/operations/lesson-timetable-update", request);
}

export async function generateSchoolExamTimetable(request: import("../types/app").SchoolExamTimetableCreateRequest): Promise<{ id: string }> {
  return postJson("/school/admin/operations/exam-timetable-generate", request);
}

export async function updateSchoolExamTimetable(request: { schoolId: string; timetableId: string; plan: import("../types/app").SchoolExamTimetablePlan }): Promise<{ id: string }> {
  return postJson("/school/admin/operations/exam-timetable-update", request);
}

export async function exportSchoolAdministrationData(schoolId: string): Promise<{ filename: string; content: string }> {
  return postJson("/school/admin/operations/export", { schoolId });
}

export async function getSchoolAdministrationModules(schoolId: string): Promise<{
  modules: Array<{ code: SchoolAdministrationModuleCode; name: string }>;
  grants: import("../types/app").SchoolAdministrationGrant[];
}> {
  return postJson("/school/owner/administration/modules", { schoolId });
}

export async function updateSchoolAdministrationModules(request: {
  schoolId: string;
  modules: SchoolAdministrationModuleCode[];
  startsAt: string;
  endsAt: string;
}): ReturnType<typeof getSchoolAdministrationModules> {
  return postJson("/school/owner/administration/modules", { ...request, update: true });
}

function withVariantMeta<T extends object>(body: T) {
  const profile = "profile" in body ? (body as { profile?: { language?: string } | null }).profile : null;
  const language = normalizeLanguage(profile?.language);
  return {
    ...body,
    appVariant: appVariant.id,
    appAudienceLabel: appVariant.audienceLabel,
    appGuidance: appVariant.aiGuidance,
    learnerLanguage: language,
    learnerLanguageLabel: getLanguagePromptLabel(language),
  };
}

function buildDemoQuestions(request: QuestionRequest): Question[] {
  const focusLabel =
    request.focusMode === "topic" && request.topicLabel ? `${request.topicLabel} in ${request.subject.name}` : request.subject.name;
  const base = [
    {
      stem: `Which option best matches this ${focusLabel.toLowerCase()} concept?`,
      explanation: "The correct option is the one that directly matches the concept being practiced.",
    },
    {
      stem: `Choose the most accurate answer for this ${request.grade} ${focusLabel.toLowerCase()} problem.`,
      explanation: "A strong answer uses the key rule or idea for this topic.",
    },
    {
      stem: "Your AI coach wants to check your understanding. What is the best answer?",
      explanation: "Look for the option that follows the clearest logic, not just the one that looks familiar.",
    },
  ];

  return Array.from({ length: request.questionCount }, (_, index) => {
    const template = base[index % base.length];
    const label =
      request.focusMode === "topic" && request.topicLabel
        ? `${request.topicLabel} Level ${request.level}`
        : `${request.subject.name} Level ${request.level}`;
    const correct = `${label} answer ${index + 1}`;
    return {
      id: `${request.subject.id}-${request.level}-${index + 1}`,
      prompt: `${template.stem} (${request.difficulty}, question ${index + 1})`,
      options: [
        correct,
        `${label} distractor A`,
        `${label} distractor B`,
        `${label} distractor C`,
      ],
      answer: correct,
      explanation: `${template.explanation} ${request.subject.aiPromptHint}`,
    };
  });
}

function buildFallbackQuestionResponse(request: QuestionRequest, fallbackReason?: string): QuestionResponse {
  const localQuestions = getLocalQuestions(request);
  const diverseLocalQuestions = filterDiverseQuestions(localQuestions, request.recentQuestionPrompts);

  if (diverseLocalQuestions.length > 0) {
    return {
      questions: diverseLocalQuestions,
      source: "local",
      fallbackReason,
    };
  }

  return {
    questions: buildDemoQuestions(request),
    source: "demo",
    fallbackReason,
  };
}

function fillVerifiedQuestionsFromLocal(
  request: QuestionRequest,
  verifiedQuestions: Question[]
): Question[] {
  const diverseVerifiedQuestions = filterDiverseQuestions(verifiedQuestions, request.recentQuestionPrompts);
  const seenIds = new Set(diverseVerifiedQuestions.map((question) => question.id));
  const seenPrompts = new Set(
    diverseVerifiedQuestions.map((question) => normalizeForValidation(question.prompt).toLowerCase())
  );
  const localQuestions = getLocalQuestions({ ...request, questionCount: request.questionCount });
  const merged = [...diverseVerifiedQuestions];

  for (const question of filterDiverseQuestions(localQuestions, [
    ...(request.recentQuestionPrompts ?? []),
    ...diverseVerifiedQuestions.map((entry) => entry.prompt),
  ])) {
    const normalizedPrompt = normalizeForValidation(question.prompt).toLowerCase();
    if (seenIds.has(question.id) || seenPrompts.has(normalizedPrompt)) continue;
    merged.push(question);
    seenIds.add(question.id);
    seenPrompts.add(normalizedPrompt);
    if (merged.length >= request.questionCount) break;
  }

  return merged.slice(0, request.questionCount);
}

function normalizeForValidation(value: string) {
  return value
    .replace(/[–—−]/g, "-")
    .replace(/\s+/g, " ")
    .trim();
}

function normalizeTopicLikeLabel(value: string) {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
    .replace(/\s+/g, " ")
    .replace(/\b(pencils|erasers|books|pens|items|equations)\b/g, (match) => match.replace(/s$/, ""));
}

function extractOptionNumber(option: string) {
  const match = option.replace(/,/g, "").match(/(?:₦|N)?\s*(-?\d+(?:\.\d+)?)/i);
  if (!match) {
    return null;
  }

  const parsed = Number(match[1]);
  return Number.isFinite(parsed) ? parsed : null;
}

function buildLinearEvaluator(expression: string, variableName: string) {
  const base = normalizeForValidation(expression).replace(/\s+/g, "");
  const canonical = base.replace(new RegExp(variableName, "gi"), "x");
  const withMultiplication = canonical
    .replace(/(\d)(x|\()/g, "$1*$2")
    .replace(/x\(/g, "x*(")
    .replace(/\)(\d|x)/g, ")*$1");

  if (!/^[0-9x+\-*/().]+$/.test(withMultiplication)) {
    return null;
  }

  const fn = new Function("x", `"use strict"; return (${withMultiplication});`) as (x: number) => number;
  return (x: number) => {
    const result = fn(x);
    return Number.isFinite(result) ? result : null;
  };
}

function inferLinearEquationAnswer(prompt: string) {
  const normalized = normalizeForValidation(prompt);
  const equationMatch = normalized.match(/([0-9a-zA-Z+\-*/().\s]+)=([0-9a-zA-Z+\-*/().\s]+)/);
  if (!equationMatch) {
    return null;
  }

  const variableMatch = normalized.match(/\b([a-zA-Z])\b|(?<=[(*/+\-])([a-zA-Z])(?=[)*/+\-\s=])|(\d)([a-zA-Z])/);
  const variableName = variableMatch?.[1] ?? variableMatch?.[2] ?? variableMatch?.[4];
  if (!variableName) {
    return null;
  }

  const leftEvaluator = buildLinearEvaluator(equationMatch[1], variableName);
  const rightEvaluator = buildLinearEvaluator(equationMatch[2], variableName);
  if (!leftEvaluator || !rightEvaluator) {
    return null;
  }

  const left0 = leftEvaluator(0);
  const left1 = leftEvaluator(1);
  const left2 = leftEvaluator(2);
  const right0 = rightEvaluator(0);
  const right1 = rightEvaluator(1);
  const right2 = rightEvaluator(2);

  if ([left0, left1, left2, right0, right1, right2].some((value) => value === null)) {
    return null;
  }

  const leftSlope = (left1 as number) - (left0 as number);
  const rightSlope = (right1 as number) - (right0 as number);
  const leftSecondDiff = (left2 as number) - 2 * (left1 as number) + (left0 as number);
  const rightSecondDiff = (right2 as number) - 2 * (right1 as number) + (right0 as number);
  if (Math.abs(leftSecondDiff) > 0.0001 || Math.abs(rightSecondDiff) > 0.0001) {
    return null;
  }

  const coefficient = leftSlope - rightSlope;
  if (Math.abs(coefficient) < 0.0001) {
    return null;
  }

  const constant = (right0 as number) - (left0 as number);
  const answer = constant / coefficient;
  return Number.isFinite(answer) ? answer : null;
}

function inferMoneyWordProblemAnswer(prompt: string) {
  const normalized = normalizeForValidation(prompt);
  if (!/\b(how much|total cost|spend in total|altogether)\b/i.test(normalized)) {
    return null;
  }

  const priceEntries = Array.from(normalized.matchAll(/\b(?:an?|each)\s+([a-zA-Z][a-zA-Z\s-]*?)\s+for\s+(?:₦|N)\s?(\d+(?:\.\d+)?)/gi));
  const quantitySectionMatch = normalized.match(/\bbuys?\s+(.+?)(?:[.?!]|$)/i);
  if (priceEntries.length === 0 || !quantitySectionMatch) {
    return null;
  }

  const prices = new Map<string, number>();
  for (const entry of priceEntries) {
    prices.set(normalizeTopicLikeLabel(entry[1]), Number(entry[2]));
  }

  const quantityEntries = Array.from(quantitySectionMatch[1].matchAll(/(\d+)\s+([a-zA-Z][a-zA-Z\s-]*)/g));
  if (quantityEntries.length === 0) {
    return null;
  }

  let total = 0;
  let matchedAny = false;
  for (const entry of quantityEntries) {
    const itemKey = normalizeTopicLikeLabel(entry[2]);
    const unitPrice = prices.get(itemKey);
    if (typeof unitPrice !== "number") {
      continue;
    }

    matchedAny = true;
    total += Number(entry[1]) * unitPrice;
  }

  return matchedAny ? total : null;
}

function inferExpectedAnswer(question: Question) {
  return inferLinearEquationAnswer(question.prompt) ?? inferMoneyWordProblemAnswer(question.prompt);
}

function hasConsistentGeneratedAnswer(question: Question) {
  const expectedAnswer = inferExpectedAnswer(question);
  if (expectedAnswer === null) {
    return true;
  }

  const selectedNumber = extractOptionNumber(question.answer);
  if (selectedNumber === null) {
    return true;
  }

  return Math.abs(selectedNumber - expectedAnswer) < 0.0001;
}

function validateQuestions(questions: Question[], expectedCount: number) {
  if (!Array.isArray(questions) || questions.length === 0) {
    throw new Error("AI did not return any questions.");
  }

  const cleaned = questions
    .filter((question) => {
      return (
        typeof question.prompt === "string" &&
        Array.isArray(question.options) &&
        question.options.length === 4 &&
        typeof question.answer === "string" &&
        question.options.includes(question.answer) &&
        typeof question.explanation === "string" &&
        hasConsistentGeneratedAnswer(question)
      );
    })
    .slice(0, expectedCount)
    .map((question, index) => ({
      id: question.id || `ai-${index + 1}-${Date.now()}`,
      prompt: question.prompt.trim(),
      options: question.options.map((option) => option.trim()),
      answer: question.answer.trim(),
      explanation: question.explanation.trim(),
    }));

  if (cleaned.length === 0) {
    throw new Error("AI returned invalid question data.");
  }

  return cleaned;
}

async function generateWithGemini(request: QuestionRequest): Promise<QuestionResponse> {
  if (!geminiApiKey) {
    throw new Error("Gemini API key is not configured.");
  }

  const candidateCount = Math.min(20, Math.max(request.questionCount + 4, Math.ceil(request.questionCount * 1.5)));
  const generationRequest = { ...request, questionCount: candidateCount };
  const prompt = [
    "Generate a JSON object with a `questions` array for a mobile quiz app.",
    ...buildPromptLines(generationRequest),
    "Return only valid JSON.",
    "Each question must include: id, prompt, options, answer, explanation.",
    "Each question must have exactly 4 options and one correct answer that matches one option exactly.",
    "Solve each question fully before writing the options.",
    "Check that the marked answer, the working, and the explanation all agree exactly before you return the question.",
    "If your explanation proves a different answer, rewrite the question and options so only one option remains correct.",
    "Never return a question with more than one defensible correct option.",
    "Keep the content age-appropriate and factually correct.",
  ].join("\n");

  const response = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${geminiModel}:generateContent`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": geminiApiKey,
      },
      body: JSON.stringify({
        contents: [
          {
            parts: [{ text: prompt }],
          },
        ],
        generationConfig: {
          temperature: 0.2,
          response_mime_type: "application/json",
          response_schema: {
            type: "OBJECT",
            properties: {
              questions: {
                type: "ARRAY",
                items: {
                  type: "OBJECT",
                  properties: {
                    id: { type: "STRING" },
                    prompt: { type: "STRING" },
                    options: {
                      type: "ARRAY",
                      items: { type: "STRING" },
                    },
                    answer: { type: "STRING" },
                    explanation: { type: "STRING" },
                  },
                  required: ["id", "prompt", "options", "answer", "explanation"],
                },
              },
            },
            required: ["questions"],
          },
        },
      }),
    }
  );

  if (!response.ok) {
    throw new Error(`Gemini request failed with status ${response.status}`);
  }

  const payload = (await response.json()) as {
    candidates?: Array<{
      content?: {
        parts?: Array<{ text?: string }>;
      };
    }>;
  };

  const text = payload.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!text) {
    throw new Error("Gemini did not return text content.");
  }

  const parsed = JSON.parse(text) as { questions: Question[] };
  const candidates = filterDiverseQuestions(validateQuestions(parsed.questions, candidateCount), request.recentQuestionPrompts);
  const verificationResponse = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${geminiVerifierModel}:generateContent`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": geminiApiKey,
      },
      body: JSON.stringify({
        contents: [
          {
            parts: [
              {
                text: [
                  "Independently solve and verify these educational multiple-choice candidates.",
                  "Do not trust the proposed answer or explanation. Reject ambiguity, multiple correct options, factual errors, and incorrect explanations.",
                  "Use high confidence only when the result is clearly established.",
                  JSON.stringify(
                    candidates.map((question, candidateIndex) => ({
                      candidateIndex,
                      prompt: question.prompt,
                      options: question.options,
                      proposedExplanation: question.explanation,
                    }))
                  ),
                ].join("\n"),
              },
            ],
          },
        ],
        generationConfig: {
          temperature: 0.1,
          response_mime_type: "application/json",
          response_schema: {
            type: "OBJECT",
            properties: {
              results: {
                type: "ARRAY",
                items: {
                  type: "OBJECT",
                  properties: {
                    candidateIndex: { type: "INTEGER" },
                    correctOptionIndex: { type: "INTEGER" },
                    confidence: { type: "STRING", enum: ["high", "medium", "low"] },
                    isUnambiguous: { type: "BOOLEAN" },
                    explanationAccurate: { type: "BOOLEAN" },
                  },
                  required: [
                    "candidateIndex",
                    "correctOptionIndex",
                    "confidence",
                    "isUnambiguous",
                    "explanationAccurate",
                  ],
                },
              },
            },
            required: ["results"],
          },
        },
      }),
    }
  );

  if (!verificationResponse.ok) {
    throw new Error(`Gemini verification failed with status ${verificationResponse.status}`);
  }

  const verificationPayload = (await verificationResponse.json()) as {
    candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
  };
  const verificationText = verificationPayload.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!verificationText) throw new Error("Gemini verifier did not return text content.");
  const verification = JSON.parse(verificationText) as {
    results?: Array<{
      candidateIndex: number;
      correctOptionIndex: number;
      confidence: "high" | "medium" | "low";
      isUnambiguous: boolean;
      explanationAccurate: boolean;
    }>;
  };
  const resultByIndex = new Map((verification.results ?? []).map((result) => [result.candidateIndex, result]));
  const verified = candidates.filter((question, candidateIndex) => {
    const result = resultByIndex.get(candidateIndex);
    return (
      result?.confidence === "high" &&
      result.isUnambiguous === true &&
      result.explanationAccurate === true &&
      result.correctOptionIndex === question.options.indexOf(question.answer)
    );
  });
  if (verified.length === 0) throw new Error("No Gemini questions passed independent verification.");

  return {
    questions: fillVerifiedQuestionsFromLocal(request, verified),
    source: "remote",
  };
}

export async function generateQuestions(request: QuestionRequest): Promise<QuestionResponse> {
  if (aiMode !== "demo") {
    try {
      if (apiUrl) {
        const response = await postJson<Record<string, unknown>, QuestionResponse>(
          "/questions",
          withVariantMeta(request) as unknown as Record<string, unknown>
        );
        const verifiedQuestions = validateQuestions(response.questions, request.questionCount);
        const questions = fillVerifiedQuestionsFromLocal(request, verifiedQuestions);
        if (questions.length === 0) throw new Error("The generated set repeated questions from the learner's recent sessions.");
        return {
          questions,
          source: response.source === "local" || response.source === "demo" ? response.source : "remote",
        };
      }

      if (geminiApiKey) {
        return generateWithGemini(request);
      }
    } catch (error) {
      return buildFallbackQuestionResponse(
        request,
        error instanceof Error ? error.message : "The AI question service is temporarily unavailable."
      );
    }
  }

  return buildFallbackQuestionResponse(request);
}

export async function generateFeedback(request: FeedbackRequest): Promise<string> {
  if (apiUrl && aiMode !== "demo") {
    try {
      const response = await postJson<Record<string, unknown>, { feedback: string }>(
        "/feedback",
        withVariantMeta(request) as unknown as Record<string, unknown>
      );
      return response.feedback;
    } catch {
      // Fall back to local feedback so session completion is never blocked.
    }
  }

  if (request.score >= 85) {
    return `Excellent work in ${request.topicLabel ?? request.subject.name}. Your accuracy shows real confidence at ${request.grade} level.`;
  }

  if (request.score >= 70) {
    return `Strong effort. You are building solid momentum in ${request.topicLabel ?? request.subject.name}, and a little review will push you even higher.`;
  }

  return `You are still learning, and that is progress. Focus on the fundamentals in ${request.topicLabel ?? request.subject.name} and try another round with your AI coach.`;
}

export async function generateCoachPlan(request: CoachPlanRequest): Promise<string[]> {
  if (apiUrl && aiMode !== "demo") {
    try {
      const response = await postJson<Record<string, unknown>, { plan: string[] }>(
        "/coach-plan",
        withVariantMeta(request) as unknown as Record<string, unknown>
      );
      return response.plan;
    } catch {
      // Fall back to a local study plan so results can still render.
    }
  }

  return [
    `Review ${(request.topicLabel ?? request.subject.name).toLowerCase()} for 10 minutes.`,
    `Redo level ${request.level} in training mode.`,
  ];
}

export async function generateCreatedCourseMetadata(
  request: import("../types/app").CreatedCourseMetadataRequest
): Promise<import("../types/app").CreatedCourseMetadataResponse> {
  if (apiUrl && aiMode !== "demo") {
    try {
      return await postJson("/courses/metadata", withVariantMeta(request));
    } catch {
      // Keep personal course creation available if AI metadata generation is temporarily unavailable.
    }
  }
  const suppliedTopics = request.subtitle
    ?.split(/[,;]+/)
    .map((topic) => topic.trim())
    .filter(Boolean) ?? [];
  return {
    subtitle: request.subtitle?.trim() || "Foundations, methods, applications, and specialist branches",
    description: `A personalized course covering the foundations, methods, applications, and major branches of ${request.title.trim()}.`,
    topics: suppliedTopics.length ? suppliedTopics : ["Foundations", "Core methods", "Applications", "Specialist branches"],
    icon: "book-education-outline",
  };
}

export async function generateBreather(request: BreatherRequest): Promise<BreatherContent> {
  if (apiUrl && aiMode !== "demo") {
    const response = await postJson<Record<string, unknown>, { breather: BreatherContent }>(
      "/breather",
      withVariantMeta(request) as unknown as Record<string, unknown>
    );
    return response.breather;
  }

  throw new Error("Live breather generation is unavailable.");
}

export async function generateLearningLesson(request: LearningLessonRequest): Promise<LearningLesson> {
  if (!apiUrl || aiMode === "demo") {
    throw new Error("Live lesson generation is unavailable.");
  }

  const response = await postJson<Record<string, unknown>, { lesson: LearningLesson }>(
    "/learning-hub/lesson",
    withVariantMeta(request) as unknown as Record<string, unknown>
  );
  return response.lesson;
}

export async function askLearningHubQuestion(request: LearningHubQuestionRequest): Promise<string> {
  if (!apiUrl || aiMode === "demo") {
    throw new Error("Live Learning Hub answers are unavailable.");
  }

  const response = await postJson<Record<string, unknown>, { answer: string }>(
    "/learning-hub/ask",
    request as unknown as Record<string, unknown>
  );
  return response.answer;
}

export async function submitPastQuestions(request: PastQuestionSubmitRequest): Promise<PastQuestionSubmitResponse> {
  if (!apiUrl || aiMode === "demo") throw new Error("Live Past Q&A is unavailable.");
  return postJson("/learning-hub/past-questions/submit", withVariantMeta(request));
}

export async function searchPastQuestions(query: string): Promise<PastQuestionSearchResponse> {
  if (!apiUrl || aiMode === "demo") throw new Error("The Past Q&A library is unavailable.");
  return postJson("/learning-hub/past-questions/search", withVariantMeta({ query }));
}

export async function joinCompetition(request: CompetitionJoinRequest): Promise<CompetitionJoinResponse> {
  return postJson("/competition/join", withVariantMeta(request));
}

export async function createCompetitionChallenge(
  request: CompetitionChallengeCreateRequest
): Promise<CompetitionChallengeCreateResponse> {
  return postJson("/competition/challenge/create", withVariantMeta(request));
}

export async function createGroupCompetition(
  request: GroupCompetitionCreateRequest
): Promise<GroupCompetitionResponse> {
  return postJson("/competition/group/create", withVariantMeta(request));
}

export async function joinGroupCompetition(
  request: GroupCompetitionJoinRequest
): Promise<GroupCompetitionResponse> {
  return postJson("/competition/group/join", withVariantMeta(request));
}

export async function getGroupCompetitionStatus(
  request: GroupCompetitionStatusRequest
): Promise<GroupCompetitionResponse> {
  return postJson("/competition/group/status", withVariantMeta(request));
}

export async function listCompetitionChallenges(
  request: CompetitionChallengeListRequest
): Promise<CompetitionChallengeListResponse> {
  return postJson("/competition/challenge/list", withVariantMeta(request));
}

export async function acceptCompetitionChallenge(
  request: CompetitionChallengeAcceptRequest
): Promise<CompetitionChallengeAcceptResponse> {
  return postJson("/competition/challenge/accept", withVariantMeta(request));
}

export async function joinCompetitionChampionship(
  request: CompetitionChampionshipInterestRequest
): Promise<CompetitionChampionshipInterestResponse> {
  return postJson("/competition/challenge/championship/join", withVariantMeta(request));
}

export async function enterCompetitionChampionship(
  request: CompetitionChampionshipEnterRequest
): Promise<CompetitionChampionshipEnterResponse> {
  return postJson("/competition/challenge/championship/enter", withVariantMeta(request));
}

export async function decideCompetitionChallengeAsCreator(
  request: CompetitionChallengeCreatorDecisionRequest
): Promise<CompetitionChallengeCreatorDecisionResponse> {
  return postJson("/competition/challenge/creator-decision", withVariantMeta(request));
}

export async function getCompetitionLeaderboard(
  request: CompetitionLeaderboardRequest
): Promise<CompetitionLeaderboardResponse> {
  return postJson("/competition/leaderboard", withVariantMeta(request));
}

export async function requestCompetitionRematch(
  request: CompetitionRematchRequest
): Promise<CompetitionRematchResponse> {
  return postJson("/competition/rematch/request", withVariantMeta(request));
}

export async function getCompetitionRematchStatus(
  request: CompetitionRematchStatusRequest
): Promise<CompetitionRematchResponse> {
  return postJson("/competition/rematch/status", withVariantMeta(request));
}

export async function acceptCompetitionRematch(
  request: CompetitionRematchAcceptRequest
): Promise<CompetitionRematchResponse> {
  return postJson("/competition/rematch/accept", withVariantMeta(request));
}

export async function getCompetitionChallengeStatus(
  request: CompetitionChallengeStatusRequest
): Promise<CompetitionChallengeStatusResponse> {
  return postJson("/competition/challenge/status", withVariantMeta(request));
}

export async function getCompetitionStatus(request: CompetitionStatusRequest): Promise<CompetitionStatusResponse> {
  return postJson("/competition/status", withVariantMeta(request));
}

export async function updateCompetitionProgress(
  request: CompetitionProgressUpdateRequest
): Promise<CompetitionProgressUpdateResponse> {
  return postJson("/competition/progress", withVariantMeta(request));
}

export async function submitCompetitionResult(request: CompetitionSubmitRequest): Promise<CompetitionSubmitResponse> {
  return postJson("/competition/submit", withVariantMeta(request));
}

export async function sendCompetitionChat(request: CompetitionChatSendRequest): Promise<CompetitionChatSendResponse> {
  return postJson("/competition/chat", withVariantMeta(request));
}

export async function registerPushToken(
  request: PushTokenRegisterRequest
): Promise<PushTokenRegisterResponse> {
  return postJson("/notifications/register-push-token", withVariantMeta(request));
}

export async function getAccountSubscriptionStatus(
  request: AccountSubscriptionStatusRequest
): Promise<AccountSubscriptionStatusResponse> {
  return postJson("/subscriptions/status", withVariantMeta(request));
}

export async function syncPaddleSubscriptionPurchase(
  request: PaddleSubscriptionSyncRequest
): Promise<AccountSubscriptionStatusResponse> {
  return postJson("/subscriptions/paddle/sync", withVariantMeta(request));
}

export async function syncClassroomProfile(request: ClassroomProfileSyncRequest) {
  return postJson("/classroom/profile/upsert", withVariantMeta(request));
}

export async function manageSchoolTeacherClass(action: "claim" | "student-code", request: { teacherProfile: import("../types/app").UserProfile; classCode?: string; classId?: string }): Promise<ClassroomClassCreateResponse> {
  return postJson(`/classroom/classes/${action}`, withVariantMeta(request));
}

export async function listSchoolClasses(schoolId: string): Promise<{ classes: import("../types/school-classrooms").SchoolClassRecord[] }> {
  return postJson("/school/admin/classes/list", { schoolId });
}
export async function createSchoolClass(request: { schoolId: string; className: string; appVariant: string; teacherMembershipId: string; codePolicy: "shared" | "teacher_generated"; subject?: { id: string; name: string } | null }): Promise<{ classroom: import("../types/school-classrooms").SchoolClassRecord }> {
  return postJson("/school/admin/classes/create", request);
}
export async function linkSchoolClass(schoolId: string, classCode: string) {
  return postJson("/school/admin/classes/link", { schoolId, classCode });
}
export async function getSchoolClassDetails(schoolId: string, classId: string): Promise<import("../types/school-classrooms").SchoolClassDetails> {
  return postJson("/school/admin/classes/details", { schoolId, classId });
}
export async function reviewSchoolClassActivity(request: { schoolId: string; classId: string; activityId: string; decision: "approve" | "approve_and_publish" | "request_changes"; comment?: string }) {
  return postJson("/school/admin/classes/review-activity", request);
}

export async function createClassroomClass(
  request: ClassroomClassCreateRequest
): Promise<ClassroomClassCreateResponse> {
  return postJson("/classroom/classes/create", withVariantMeta(request));
}

export async function listClassroomClasses(
  request: ClassroomClassListRequest
): Promise<ClassroomClassListResponse> {
  return postJson("/classroom/classes/list", withVariantMeta(request));
}

export async function getClassroomDetails(
  request: ClassroomClassDetailsRequest
): Promise<ClassroomClassDetailsResponse> {
  return postJson("/classroom/classes/details", withVariantMeta(request));
}

export async function updateClassroomClass(
  request: ClassroomClassUpdateRequest
): Promise<ClassroomMembershipMutationResponse> {
  return postJson("/classroom/classes/update", withVariantMeta(request));
}

export async function deleteClassroomClass(
  request: ClassroomClassDeleteRequest
): Promise<ClassroomDeleteResponse> {
  return postJson("/classroom/classes/delete", withVariantMeta(request));
}

export async function removeClassroomMember(
  request: ClassroomClassMemberRemoveRequest
): Promise<ClassroomMembershipMutationResponse> {
  return postJson("/classroom/classes/member/remove", withVariantMeta(request));
}

export async function requestJoinClassroom(
  request: ClassroomJoinClassRequest
): Promise<ClassroomMembershipMutationResponse> {
  return postJson("/classroom/classes/join", withVariantMeta(request));
}

export async function acceptClassroomInvitationLink(
  request: ClassroomInviteLinkAcceptRequest
): Promise<ClassroomMembershipMutationResponse> {
  return postJson("/classroom/classes/invite-link/accept", withVariantMeta(request));
}

export async function inviteStudentToClassroom(
  request: ClassroomInviteStudentRequest
): Promise<ClassroomMembershipMutationResponse> {
  return postJson("/classroom/classes/invite", withVariantMeta(request));
}

export async function respondToClassroomMembership(
  request: ClassroomMembershipDecisionRequest
): Promise<ClassroomMembershipMutationResponse> {
  return postJson("/classroom/classes/membership/respond", withVariantMeta(request));
}

export async function generateClassroomQuestionCandidates(
  request: ClassroomQuestionCandidateRequest
): Promise<ClassroomQuestionCandidateResponse> {
  const body = withVariantMeta(request);

  try {
    return await postJson("/classroom/assignments/candidates", body);
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    const isTransientGenerationFailure =
      /status 5\d\d/i.test(message) ||
      /unexpected token|malformed structured output|no generated questions passed/i.test(message);

    if (!isTransientGenerationFailure) {
      throw error;
    }

    return postJson("/classroom/assignments/candidates", body);
  }
}

export async function createClassroomAssignment(
  request: ClassroomActivityCreateRequest
): Promise<ClassroomActivityCreateResponse> {
  return postJson("/classroom/assignments/create", withVariantMeta(request));
}

export async function createClassroomExternalResults(
  request: ClassroomExternalResultsCreateRequest
): Promise<ClassroomExternalResultsCreateResponse> {
  return postJson("/classroom/assignments/manual-results", withVariantMeta(request));
}

export async function duplicateClassroomActivity(
  request: ClassroomActivityDuplicateRequest
): Promise<ClassroomActivityCreateResponse> {
  return postJson("/classroom/assignments/duplicate", withVariantMeta(request));
}

export async function deleteClassroomActivity(
  request: ClassroomActivityDeleteRequest
): Promise<ClassroomDeleteResponse> {
  return postJson("/classroom/assignments/delete", withVariantMeta(request));
}

export async function importClassroomLessonNoteText(request: {
  teacherProfile: UserProfile;
} & ({ classId: string; attachment: LessonNoteAttachmentInput } | { noteId: string })): Promise<{ content: string; truncated: boolean }> {
  return postJson("/classroom/lesson-notes/import-text", withVariantMeta(request));
}

export async function refineClassroomLessonNote(
  request: ClassroomLessonNoteRefineRequest
): Promise<ClassroomLessonNoteRefineResponse> {
  return postJson("/classroom/lesson-notes/refine", withVariantMeta(request));
}

export async function createClassroomLessonNote(
  request: ClassroomLessonNoteCreateRequest
): Promise<ClassroomLessonNoteMutationResponse> {
  return postJson("/classroom/lesson-notes/create", withVariantMeta(request));
}

export async function updateClassroomLessonNote(
  request: ClassroomLessonNoteUpdateRequest
): Promise<ClassroomLessonNoteMutationResponse> {
  return postJson("/classroom/lesson-notes/update", withVariantMeta(request));
}

export async function listClassroomLessonNotes(
  request: ClassroomLessonNoteListRequest
): Promise<ClassroomLessonNoteListResponse> {
  return postJson("/classroom/lesson-notes/list", withVariantMeta(request));
}

export async function getClassroomLessonNoteAttachment(
  request: ClassroomLessonNoteAttachmentRequest
): Promise<ClassroomLessonNoteAttachmentResponse> {
  return postJson("/classroom/lesson-notes/attachment", withVariantMeta(request));
}

export async function deleteClassroomLessonNote(
  request: ClassroomLessonNoteDeleteRequest
): Promise<ClassroomDeleteResponse> {
  return postJson("/classroom/lesson-notes/delete", withVariantMeta(request));
}

export async function createActivityFromClassroomLessonNote(
  request: ClassroomLessonNoteActivityCreateRequest
): Promise<ClassroomLessonNoteActivityCreateResponse> {
  return postJson("/classroom/lesson-notes/activity/create", withVariantMeta(request));
}

export async function generateLessonNoteActivityCandidates(
  request: ClassroomLessonNoteActivityCandidateRequest
): Promise<ClassroomLessonNoteActivityCandidateResponse> {
  return postJson("/classroom/lesson-notes/activity/candidates", withVariantMeta(request));
}

export async function listClassroomChatMessages(
  request: ClassroomChatListRequest
): Promise<ClassroomChatListResponse> {
  return postJson("/classroom/chat/list", withVariantMeta(request));
}

export async function sendClassroomChatMessage(
  request: ClassroomChatSendRequest
): Promise<ClassroomChatSendResponse> {
  return postJson("/classroom/chat/send", withVariantMeta(request));
}

export async function updateClassroomActivity(
  request: ClassroomActivityUpdateRequest
): Promise<ClassroomActivityCreateResponse> {
  return postJson("/classroom/assignments/update", withVariantMeta(request));
}

export async function publishApprovedClassroomActivity(request: { teacherProfile: import("../types/app").UserProfile; activityId: string }): Promise<ClassroomActivityCreateResponse> {
  return postJson("/classroom/assignments/publish-approved", withVariantMeta(request));
}

export async function listClassroomActivities(
  request: ClassroomActivityListRequest
): Promise<ClassroomActivityListResponse> {
  return postJson("/classroom/assignments/list", withVariantMeta(request));
}

export async function getClassroomActivityDetails(
  request: ClassroomActivityDetailsRequest
): Promise<ClassroomActivityDetailsResponse> {
  return postJson("/classroom/assignments/details", withVariantMeta(request));
}

export async function submitClassroomActivity(
  request: ClassroomActivitySubmitRequest
): Promise<ClassroomActivitySubmitResponse> {
  return postJson("/classroom/assignments/submit", withVariantMeta(request));
}

export async function recordClassroomActivitySecurityEvent(
  request: ClassroomActivitySecurityEventRequest
): Promise<{ event: { eventId: string; eventType: string; occurredAt: number } }> {
  return postJson("/classroom/assignments/security-event", withVariantMeta(request));
}

export async function gradeClassroomActivitySubmission(
  request: ClassroomActivityGradeRequest
): Promise<{ submission: ClassroomSubmissionDetail }> {
  return postJson("/classroom/assignments/grade", withVariantMeta(request));
}

export async function publishClassroomActivityResultsToSchool(
  request: import("../types/app").ClassroomActivityPublishSchoolResultsRequest
): Promise<import("../types/app").ClassroomActivityPublishSchoolResultsResponse> {
  return postJson("/classroom/assignments/publish-school-results", withVariantMeta(request));
}

export async function exportOfflineExamPackages(
  request: import("../types/app").OfflineExamPackageExportRequest
): Promise<import("../types/app").OfflineExamPackageExportResponse> {
  return postJson("/classroom/assignments/offline-export", withVariantMeta(request));
}
