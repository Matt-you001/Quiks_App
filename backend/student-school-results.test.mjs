import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { reportSheetHtml } from "../lib/school-report-print.ts";
import { DEFAULT_SCHOOL_REPORT_TEMPLATES } from "./school-results.mjs";

const dir = await mkdtemp(join(tmpdir(), "quiks-student-results-"));
process.env.SCHOOL_STORE_PATH = join(dir, "school.json");
process.env.CLASSROOM_STORE_PATH = join(dir, "classroom.json");
const school = { id: "s1", name: "School" };
const alice = { principalId: "p:alice", email: "alice@example.test", emailVerified: true };
const member = { membershipId: "alice", schoolId: "s1", displayName: "Alice", role: "student", status: "active", ...alice };
await writeFile(process.env.SCHOOL_STORE_PATH, JSON.stringify({ schools: { s1: school, s2: { id: "s2" } }, memberships: {
  alice: member,
  bob: { ...member, membershipId: "bob", principalId: "p:bob", email: "bob@example.test" },
  suspended: { ...member, membershipId: "suspended", status: "suspended", principalId: "p:suspended" },
} }));
const row = { resultId: "own", activityId: "quiz", schoolId: "s1", studentMembershipId: "alice", schoolRecordedAt: 10, submittedAt: 10,
  attemptNumber: 1, title: "Fractions", subject: "Math", score: 80, gradingStatus: "finalized", teacherSubmittedBy: "internal" };
const approved = { reportId: "approved", schoolId: "s1", studentMembershipId: "alice", status: "approved", revision: 1,
  schoolName: "School", title: "Term report", studentName: "Alice", email: alice.email, average: 85, comment: "Good work", audit: [],
  template: { ...DEFAULT_SCHOOL_REPORT_TEMPLATES[1], showClassPosition: true, logoDataUrl: "data:image/png;base64,AA==" },
  classPosition: 3, classSize: 30, ratingValues: { "learner-habits:attendance": "Excellent" },
  rows: [{ ...row, adjustedScore: 85, adjustmentReason: "private" }] };
const fixture = { schoolResults: {
  own: row,
  older: { ...row, resultId: "older", submittedAt: 9, score: 60 },
  unmarked: { ...row, resultId: "unmarked", submittedAt: 11, gradingStatus: "awaiting_marking" },
  unpublished: { ...row, resultId: "unpublished", activityId: "private", schoolRecordedAt: undefined },
  bob: { ...row, resultId: "bob", studentMembershipId: "bob" },
  other: { ...row, resultId: "other", schoolId: "s2" },
}, schoolReports: {
  approved,
  draft: { ...approved, reportId: "draft", status: "draft" },
  bob: { ...approved, reportId: "bob", studentMembershipId: "bob", status: "sent" },
  guardian: { ...approved, reportId: "guardian", recipientType: "guardian", status: "sent" },
  sent: { ...approved, reportId: "sent", status: "sent", updatedAt: 20 },
} };
await writeFile(process.env.CLASSROOM_STORE_PATH, JSON.stringify(fixture));
const { studentSchoolResultsRequest, schoolResultsRequest } = await import("./school-results-api.mjs");
const read = (payload = {}, principal = alice) => studentSchoolResultsRequest(principal, { schoolId: school.id, ...payload });

test("student reads only own latest finalized published marks; request cannot override identity", async () => {
  const result = await read({ studentMembershipId: "bob" });
  assert.equal(result.total, 1);
  assert.equal(result.rows[0].resultId, "own");
  assert.equal(result.rows[0].score, 80);
  assert.equal(result.rows[0].teacherSubmittedBy, undefined);
  assert.deepEqual(result.reports.map((report) => report.reportId), ["sent"]);
  await assert.rejects(read({ schoolId: "s2" }), { statusCode: 403 });
  await assert.rejects(read({}, { ...alice, principalId: "wrong" }), { statusCode: 403 });
  await assert.rejects(read({}, { ...alice, principalId: "p:suspended" }), { statusCode: 403 });
  for (const reportId of ["bob", "guardian", "draft", "approved"]) await assert.rejects(read({ reportId }), { statusCode: 404 });
});

test("confirmed publication releases approved report without email or private metadata", async () => {
  const admin = { principalId: "p:admin", name: "Admin" };
  const publish = (action, payload) => schoolResultsRequest(admin, action, { schoolId: school.id, reportId: "approved", revision: 1, ...payload },
    { context: async () => ({ school, memberships: [member], principal: admin }), send: async () => assert.fail("Publishing must not send mail.") });
  await assert.rejects(publish("publish", { confirm: false }), { statusCode: 409 });
  const released = await publish("publish", { confirm: true });
  assert.ok(released.report.studentPublishedAt);
  const { report } = await read({ reportId: "approved" });
  assert.equal(report.rows[0].score, 85);
  assert.equal(report.rows[0].adjustmentReason, undefined);
  assert.equal(report.email, undefined);
  assert.equal(report.audit, undefined);
  assert.equal(reportSheetHtml(report.printSheet), reportSheetHtml(released.report));
  assert.equal(report.printSheet.email, undefined);
  assert.equal(report.printSheet.audit, undefined);
  await assert.rejects(publish("update", { revision: released.report.revision }), { statusCode: 409 });
});

test("When released hides live marks and email-only reports until explicit release; Any time restores live marks", async () => {
  const principal = { principalId: "p:admin" };
  const configure = (action, payload = {}) => schoolResultsRequest(principal, action, { schoolId: school.id, ...payload }, {
    context: async () => ({ school, memberships: [member], principal }),
  });
  const initial = await configure("visibility");
  assert.equal(initial.mode, "any_time");
  await assert.rejects(configure("visibility-update", { mode: "invalid" }), { statusCode: 400 });
  await configure("visibility-update", { mode: "when_released" });
  assert.equal((await configure("visibility")).mode, "when_released");
  const hidden = await read();
  assert.equal(hidden.visibility, "when_released");
  assert.equal(hidden.total, 0);
  assert.deepEqual(hidden.rows, []);
  assert.deepEqual(hidden.subjects, []);
  assert.equal(hidden.average, null);
  assert.deepEqual(hidden.reports.map((report) => report.reportId), ["approved"]);
  await assert.rejects(read({ reportId: "sent" }), { statusCode: 404 });
  await configure("publish", { reportId: "sent", revision: 1, confirm: true });
  assert.equal((await read({ reportId: "sent" })).report.rows[0].score, 85);
  await configure("visibility-update", { mode: "any_time" });
  assert.equal((await read()).rows[0].score, 80);
});

test("Release result publishes a dated snapshot and does not expose later uploads or corrections", async () => {
  const { processSchoolResults, readStudentSchoolResults } = await import("./school-results.mjs");
  const local = { schoolResults: { own: { ...row } }, schoolReports: {}, submissions: {} };
  const scope = { school, principal: { principalId: "p:admin" }, memberships: [member] };
  const studentScope = { school, student: member };
  const release = (from, to) => processSchoolResults(local, "release-results", scope, { from, to, confirm: true });
  assert.throws(() => release(1, 11), /When released/);
  processSchoolResults(local, "visibility-update", scope, { mode: "when_released" });
  assert.equal(readStudentSchoolResults(local, studentScope).total, 0);
  assert.throws(() => release(11, 12), /No new finalized/);
  assert.deepEqual(release(1, 11), { releasedCount: 1, studentCount: 1 });
  local.schoolResults.own.score = 89;
  local.schoolResults.new = { ...row, resultId: "new", submittedAt: 11, schoolRecordedAt: 20, attemptNumber: 2, score: 95 };
  assert.equal(readStudentSchoolResults(local, studentScope).rows[0].score, 80);
  assert.deepEqual(release(1, 11), { releasedCount: 1, studentCount: 1 });
  assert.equal(readStudentSchoolResults(local, studentScope).rows[0].score, 95);
  assert.equal(readStudentSchoolResults(local, { school, student: { membershipId: "bob" } }).total, 0);
});

test("When released never delays Classroom scores but holds the same marks in the school portal", async () => {
  const store = await import("./classroom-store.mjs");
  const teacher = { id: "teacher", name: "Teacher", quiksId: "QX-TEACHER", role: "teacher", schoolId: school.id, schoolMembershipId: "teacher" };
  const student = { id: "student", name: "Alice", quiksId: "QX-STUDENT", role: "student", schoolId: school.id, schoolMembershipId: member.membershipId };
  await store.schoolResultsOperation("visibility-update", { school, principal: { principalId: "p:admin" } }, { mode: "when_released" });
  const classroom = await store.createClassroom(teacher, "Primary 4", "children");
  await store.acceptClassInviteLink(student, classroom.classCode, "children");
  const activity = await store.createClassroomActivity({
    teacherProfile: teacher, classId: classroom.classId, type: "assignment", title: "Add", subject: { id: "math", name: "Math" },
    resultVisibility: "public", questions: [{ id: "q", prompt: "1 + 1", options: ["2", "3"], answer: "2" }],
  }, "children");
  const submitted = await store.submitActivity(student, activity.activityId, { answers: [{ questionId: "q", answer: "2" }], timeTakenSeconds: 10 }, "children");
  assert.equal(submitted.activity.submitted, true);
  assert.equal(submitted.submission.score, 100);
  assert.equal((await store.listActivitiesForProfile(student, "children"))[0].score, 100);
  const details = await store.getActivityDetails(student, activity.activityId, "children");
  assert.equal(details.submissions[0].score, 100);
  assert.equal((await store.getActivityDetails(teacher, activity.activityId, "children")).submissions[0].score, 100);
  await store.publishActivityResultsToSchool(teacher, activity.activityId, "children");
  assert.equal((await read()).rows.some((row) => row.title === "Add"), false);
  await store.schoolResultsOperation("release-results", { school, principal: { principalId: "p:admin" }, memberships: [member] }, {
    from: submitted.submission.submittedAt, to: Date.now(), confirm: true,
  });
  assert.equal((await read()).rows.find((row) => row.title === "Add").score, 100);
});
