import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

const directory = await mkdtemp(join(tmpdir(), "quiks-classroom-review-"));
process.env.CLASSROOM_STORE_PATH = join(directory, "classroom.json");
const store = await import(`./classroom-store.mjs?review=${Date.now()}`);

const teacher = { id: "teacher", name: "Teacher", role: "teacher", quiksId: "QX-T", schoolId: "school", schoolMembershipId: "teacher-membership" };
const student = { id: "student", name: "Student", role: "student", quiksId: "QX-S", schoolId: "school", schoolMembershipId: "student-membership" };
const scope = { school: { id: "school" }, principal: { principalId: "admin-principal", email: "admin@school.test" }, memberships: [] };

function activityPayload(classId, title = "Cells") {
  return {
    teacherProfile: teacher,
    classId,
    type: "assignment",
    title,
    subject: { id: "biology", name: "Biology" },
    questions: [{ id: `${title}-q`, prompt: "What is a cell?", options: ["A basic unit of life", "A rock"], answer: "A basic unit of life" }],
    administratorReviewRequired: true,
  };
}

test("administrator may approve for teacher publication or approve and publish directly", async () => {
  const classroom = await store.createClassroom(teacher, "Grade 8 Biology", "teens");
  await store.acceptClassInviteLink(student, classroom.classCode, "teens");

  const first = await store.createClassroomActivity(activityPayload(classroom.classId), "teens");
  assert.equal(first.reviewStatus, "pending_review");
  assert.equal((await store.listActivitiesForProfile(student, "teens")).length, 0);
  await assert.rejects(store.getActivityDetails(student, first.activityId, "teens"), /awaiting school administrator review/);

  await store.schoolClassroomsOperation("review-activity", scope, { classId: classroom.classId, activityId: first.activityId, decision: "request_changes", comment: "Use a stronger distractor." });
  let teacherActivity = (await store.listActivitiesForProfile(teacher, "teens")).find(activity => activity.activityId === first.activityId);
  assert.equal(teacherActivity.reviewStatus, "changes_requested");
  assert.equal(teacherActivity.reviewComment, "Use a stronger distractor.");

  await store.updateClassroomActivity({ ...activityPayload(classroom.classId), activityId: first.activityId }, "teens");
  await store.schoolClassroomsOperation("review-activity", scope, { classId: classroom.classId, activityId: first.activityId, decision: "approve" });
  teacherActivity = (await store.listActivitiesForProfile(teacher, "teens")).find(activity => activity.activityId === first.activityId);
  assert.equal(teacherActivity.reviewStatus, "approved");
  assert.equal((await store.listActivitiesForProfile(student, "teens")).length, 0);

  await store.publishApprovedClassroomActivity(teacher, first.activityId, "teens");
  assert.equal((await store.listActivitiesForProfile(student, "teens"))[0].reviewStatus, "published");

  const second = await store.createClassroomActivity(activityPayload(classroom.classId, "Genetics"), "teens");
  await store.schoolClassroomsOperation("review-activity", scope, { classId: classroom.classId, activityId: second.activityId, decision: "approve_and_publish" });
  assert.equal((await store.listActivitiesForProfile(student, "teens")).find(activity => activity.activityId === second.activityId)?.reviewStatus, "published");
});
