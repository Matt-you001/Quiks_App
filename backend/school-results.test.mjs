import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

const directory = await mkdtemp(join(tmpdir(), "quiks-results-test-"));
process.env.CLASSROOM_STORE_PATH = join(directory, "classroom.json");
process.env.SCHOOL_STORE_PATH = join(directory, "school.json");
process.env.QUIKS_OWNER_EMAILS = ""; process.env.QUIKS_OWNER_UIDS = ""; process.env.QUIKS_OWNER_PRINCIPAL_IDS = "owner:1";
const admin = { principalId: "project:admin", uid: "admin", name: "Administrator", email: "", emailVerified: true };
const teacher = { id: "school-teens-teacher", name: "Teacher", role: "teacher", quiksId: "QX-TEACHER", schoolId: "s1", schoolMembershipId: "teacher" };
const student = { id: "school-teens-student", name: "Student", role: "student", quiksId: "QX-STUDENT", schoolId: "s1", schoolMembershipId: "student" };
const licence = { status: "active", startAt: Date.now() - 10000, endAt: Date.now() + 86400000, features: { reports: true } };
await writeFile(process.env.SCHOOL_STORE_PATH, JSON.stringify({ schools: { s1: { id: "s1", name: "Test School", licence }, s2: { id: "s2", name: "Other School", licence } }, memberships: {
  admin: { membershipId: "admin", schoolId: "s1", principalId: admin.principalId, role: "school_admin", status: "active" },
  student: { membershipId: "student", schoolId: "s1", principalId: "project:student", role: "student", status: "active", email: "student@example.com", displayName: "=Student", profileData: { parentEmail: "guardian@example.com" } },
  otherAdmin: { membershipId: "otherAdmin", schoolId: "s2", principalId: "project:otherAdmin", role: "school_admin", status: "active" },
} }));
const store = await import("./classroom-store.mjs");
const { getSchoolReportingContext } = await import("./school-store.mjs");
const { schoolResultsRequest } = await import("./school-results-api.mjs");
const { captureSchoolResult } = await import("./school-results.mjs");
const request = (action, payload = {}, dependencies) => schoolResultsRequest(admin, action, { schoolId: "s1", ...payload }, dependencies);
let classroom, activity, report;

test("classroom submissions populate the central register only after teacher publication", async () => {
  classroom = await store.createClassroom(teacher, "Year 8", "teens");
  await store.acceptClassInviteLink(student, classroom.classCode, "teens");
  const questions = Array.from({ length: 5 }, (_, index) => ({ id: `q${index + 1}`, prompt: `${index + 1}+1?`, options: [String(index + 2), String(index + 3)], answer: String(index + 2) }));
  activity = await store.createClassroomActivity({ teacherProfile: teacher, classId: classroom.classId, type: "assignment", title: "Fractions", subject: { id: "math", name: "Mathematics" }, questions, questionCount: 5, attemptsAllowed: 3 }, "teens");
  await store.submitActivity(student, activity.activityId, { answers: questions.map((question, index) => ({ questionId: question.id, answer: index < 3 ? question.answer : "wrong" })), timeTakenSeconds: 45 }, "teens");
  await store.submitActivity(student, activity.activityId, { answers: questions.map((question, index) => ({ questionId: question.id, answer: index < 4 ? question.answer : "wrong" })), timeTakenSeconds: 30 }, "teens");
  assert.equal((await request("list")).total, 0);
  await store.publishActivityResultsToSchool(teacher, activity.activityId, "teens");
  const latest = await request("list"); assert.equal(latest.total, 1); assert.equal(latest.rows[0].score, 80);
  assert.equal((await request("list", { filters: { attempts: "all" } })).total, 2);
  assert.equal((await request("list", { filters: { subject: "English" } })).total, 0);
  await store.submitActivity(student, activity.activityId, { answers: questions.map((question, index) => ({ questionId: question.id, answer: index < 4 ? question.answer : "wrong" })), timeTakenSeconds: 25 }, "teens");
  assert.equal((await request("list", { filters: { attempts: "all" } })).total, 2);
  await store.publishActivityResultsToSchool(teacher, activity.activityId, "teens");
  assert.equal((await request("list", { filters: { attempts: "all" } })).total, 3);
  const persisted = JSON.parse(await readFile(process.env.CLASSROOM_STORE_PATH, "utf8"));
  assert.equal(Object.keys(persisted.schoolResults).length, 3);
  assert.equal(latest.rows[0].scoreSource, "server_calculated");
});

test("student, teacher and another school's admin cannot access the register", async () => {
  for (const principalId of ["project:student", "project:teacher", "project:otherAdmin"]) {
    await assert.rejects(schoolResultsRequest({ ...admin, principalId }, "list", { schoolId: "s1" }), /school administrator/);
  }
  const other = await schoolResultsRequest({ ...admin, principalId: "project:otherAdmin" }, "list", { schoolId: "s2" });
  assert.equal(other.total, 0);
});

test("report snapshot has latest attempts, immutable source marks, audited corrections", async () => {
  report = (await request("create", { studentMembershipId: "student", title: "First term", filters: { attempts: "all" } })).report;
  assert.equal(report.rows.length, 1); assert.equal(report.average, 80);
  await assert.rejects(request("update", { reportId: report.reportId, revision: report.revision, adjustments: [{ resultId: report.rows[0].resultId, score: 85, reason: "" }] }), /reason/);
  report = (await request("update", { reportId: report.reportId, revision: report.revision, comment: "Good progress", adjustments: [{ resultId: report.rows[0].resultId, score: 85, reason: "Teacher verified correction" }] })).report;
  assert.equal(report.average, 85); assert.equal(report.rows[0].score, 80);
  assert.equal((await request("list")).rows[0].score, 80);
  assert.equal(report.audit.at(-1).action, "edited");
  await assert.rejects(request("approve", { reportId: report.reportId, revision: 1, reviewed: true }), /changed/);
});

test("results survive deleting the source activity and its classroom", async () => {
  await store.deleteClassroomActivity(teacher, activity.activityId, "teens");
  await store.deleteClassroom(teacher, classroom.classId, "teens");
  assert.equal((await request("list", { filters: { attempts: "all" } })).total, 3);
  assert.equal((await request("reports")).reports[0].rows.length, 1);
});

test("approval and explicit confirmation precede email; duplicate send is blocked", async () => {
  let sendCount = 0;
  const dependencies = { send: async (sent) => { sendCount++; assert.equal(sent.email, "student@example.com"); assert.equal(sent.rows.length, 1); return { status: "sent", messageId: "mock-provider-id" }; } };
  await assert.rejects(request("send", { reportId: report.reportId, revision: report.revision, confirm: true }, dependencies), /Approve/);
  report = (await request("approve", { reportId: report.reportId, revision: report.revision, reviewed: true })).report;
  await assert.rejects(request("send", { reportId: report.reportId, revision: report.revision, confirm: false }, dependencies), /confirm/);
  const outcomes = await Promise.allSettled([1, 2].map(() => request("send", { reportId: report.reportId, revision: report.revision, confirm: true, email: "attacker@example.com" }, dependencies)));
  assert.equal(outcomes.filter((result) => result.status === "fulfilled").length, 1);
  assert.equal(sendCount, 1);
  report = (await request("reports")).reports[0]; assert.equal(report.status, "sent");
  await assert.rejects(request("update", { reportId: report.reportId, revision: report.revision, comment: "changed" }), /locked/);
});

test("CSV export protects spreadsheet formulas; other school cannot fetch report", async () => {
  const output = await request("export", { reportId: report.reportId });
  assert.ok(output.csv.includes("'=Student")); assert.ok(output.csv.includes("Teacher verified correction"));
  await assert.rejects(schoolResultsRequest({ ...admin, principalId: "project:otherAdmin" }, "export", { schoolId: "s2", reportId: report.reportId }), /not found/);
});

test("uncertain email result remains locked and persists without blind retry", async () => {
  let draft = (await request("create", { studentMembershipId: "student", title: "Second report" })).report;
  draft = (await request("approve", { reportId: draft.reportId, revision: draft.revision, reviewed: true })).report;
  draft = (await request("send", { reportId: draft.reportId, revision: draft.revision, confirm: true }, { send: async () => ({ status: "unknown" }) })).report;
  assert.equal(draft.status, "delivery_unknown");
  await assert.rejects(request("send", { reportId: draft.reportId, revision: draft.revision, confirm: true }), /Approve/);
  const disk = JSON.parse(await readFile(process.env.CLASSROOM_STORE_PATH, "utf8"));
  assert.equal(disk.schoolReports[draft.reportId].status, "delivery_unknown");
});

test("reports can be addressed to the verified enrolment guardian and retain signatories", async () => {
  let guardianReport = (await request("create", { studentMembershipId: "student", title: "Guardian copy" })).report;
  guardianReport = (await request("update", {
    reportId: guardianReport.reportId,
    revision: guardianReport.revision,
    comment: "Shared with home",
    teacherName: "A. Teacher",
    principalName: "P. Principal",
    recipientType: "guardian",
    adjustments: [],
  })).report;
  assert.equal(guardianReport.email, "guardian@example.com");
  assert.equal(guardianReport.teacherName, "A. Teacher");
  assert.equal(guardianReport.principalName, "P. Principal");
  guardianReport = (await request("approve", { reportId: guardianReport.reportId, revision: guardianReport.revision, reviewed: true })).report;
  guardianReport = (await request("send", { reportId: guardianReport.reportId, revision: guardianReport.revision, confirm: true }, {
    send: async (sent) => {
      assert.equal(sent.recipientType, "guardian");
      assert.equal(sent.email, "guardian@example.com");
      return { status: "sent", messageId: "guardian-message" };
    },
  })).report;
  assert.equal(guardianReport.status, "sent");
  const exported = await request("export", { reportId: guardianReport.reportId });
  assert.ok(exported.csv.includes("A. Teacher"));
  assert.ok(exported.csv.includes("P. Principal"));
});

test("written results cannot be published until the teacher finalizes marking", async () => {
  const writtenClass = await store.createClassroom(teacher, "Written assessment class", "teens");
  await store.acceptClassInviteLink(student, writtenClass.classCode, "teens");
  const writtenActivity = await store.createClassroomActivity({
    teacherProfile: teacher,
    classId: writtenClass.classId,
    type: "exam",
    title: "First Term Biology Examination",
    subject: { id: "biology", name: "Biology" },
    questions: [{ id: "written", type: "written", prompt: "Explain respiration.", markingGuide: "Mentions gas exchange.", points: 5 }],
    questionCount: 1,
  }, "teens");
  assert.equal(writtenActivity.type, "exam");
  const submitted = await store.submitActivity(student, writtenActivity.activityId, { answers: [{ questionId: "written", answer: "Respiration releases energy." }], timeTakenSeconds: 60 }, "teens");
  await assert.rejects(store.publishActivityResultsToSchool(teacher, writtenActivity.activityId, "teens"), /Mark all written answers/);
  assert.equal((await request("list", { filters: { classId: writtenClass.classId } })).total, 0);
  await store.gradeActivitySubmission(teacher, writtenActivity.activityId, submitted.submission.submissionId, { grades: [{ questionId: "written", awardedPoints: 4 }] }, "teens");
  const published = await store.publishActivityResultsToSchool(teacher, writtenActivity.activityId, "teens");
  assert.equal(published.publishedCount, 1);
  const rows = (await request("list", { filters: { classId: writtenClass.classId } })).rows;
  assert.equal(rows[0].title, "First Term Biology Examination");
  assert.equal(rows[0].score, 80);
});

test("unlinked personal and cross-school profile data are not imported", () => {
  const raw = { profiles: { p: { schoolId: "wrong", schoolMembershipId: "member" } }, classrooms: { c: { schoolId: "s1" } }, activities: { a: { classId: "c" } } };
  captureSchoolResult(raw, { submissionId: "bad", activityId: "a", profileId: "p", score: 90 });
  assert.deepEqual(raw.schoolResults, {});
});

test("teacher-entered external results stay in Classroom until deliberately submitted", async () => {
  const externalClass = await store.createClassroom(teacher, "External results class", "teens");
  await store.acceptClassInviteLink(student, externalClass.classCode, "teens");
  const details = await store.getClassroomDetails(teacher, externalClass.classId, "teens");
  const studentMembership = details.members.find((member) => member.profileId === student.id);
  assert.ok(studentMembership);

  const created = await store.createManualClassroomResults(teacher, {
    classId: externalClass.classId,
    type: "test",
    title: "Paper-based Vocabulary Test",
    subject: "English Language",
    resultDate: Date.now() - 60_000,
    totalPoints: 20,
    note: "Paper scripts marked in class",
    entries: [{ membershipId: studentMembership.membershipId, pointsAwarded: 18 }],
  }, "teens");

  assert.equal(created.createdCount, 1);
  assert.equal(created.activity.externalResultEntry, true);
  let persisted = JSON.parse(await readFile(process.env.CLASSROOM_STORE_PATH, "utf8"));
  assert.equal(Object.values(persisted.schoolResults).filter((row) => row.classId === externalClass.classId).length, 0);
  assert.equal((await store.listActivitiesForProfile(student, "teens")).some((entry) => entry.activityId === created.activity.activityId), false);
  await assert.rejects(store.getActivityDetails(student, created.activity.activityId, "teens"), /not an activity to attempt/);
  await assert.rejects(store.submitActivity(student, created.activity.activityId, { answers: [], timeTakenSeconds: 0 }, "teens"), /not an activity to attempt/);

  const published = await store.publishActivityResultsToSchool(teacher, created.activity.activityId, "teens");
  assert.equal(published.publishedCount, 1);
  persisted = JSON.parse(await readFile(process.env.CLASSROOM_STORE_PATH, "utf8"));
  const rows = Object.values(persisted.schoolResults).filter((row) => row.classId === externalClass.classId);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].score, 90);
  assert.equal(rows[0].submissionSource, "teacher_manual");
  assert.equal(rows[0].manualEntryNote, "Paper scripts marked in class");
});
