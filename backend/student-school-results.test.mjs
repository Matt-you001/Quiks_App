import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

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
  title: "Term report", studentName: "Alice", email: alice.email, average: 85, comment: "Good work", audit: [],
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
  await assert.rejects(publish("update", { revision: released.report.revision }), { statusCode: 409 });
});
