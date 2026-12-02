import test from "node:test";
import assert from "node:assert/strict";
import { applyScheduledProgression, changeSchoolGrade, nextSchoolGrade, progressionCandidates } from "./school-progression.mjs";

const levels = ["Primary 6", "JSS 1", "JSS 2", "JSS 3"];
const student = (id, grade, status = "active") => ({ membershipId: id, displayName: id, role: "student", status, profileData: { grade, admissionNumber: id, classArm: "A" } });

test("progression follows configured order and excludes final, unknown, and inactive levels", () => {
  assert.equal(nextSchoolGrade(levels, " primary 6 "), "JSS 1");
  assert.equal(nextSchoolGrade(levels, "JSS 3"), undefined);
  const members = [student("eligible", "Primary 6"), student("senior", "JSS 3"), student("unknown", "P6"), student("inactive", "JSS 1", "suspended")];
  assert.deepEqual(progressionCandidates(members, levels).map((m) => m.membershipId), ["eligible"]);
});

test("scheduled promotion runs once, affects only selected students, and preserves other fields", () => {
  const selected = student("selected", "Primary 6");
  const held = student("held", "Primary 6");
  const entries = progressionCandidates([selected], levels);
  const plan = { status: "scheduled", runAt: 1000, entries };
  const calls = [];
  assert.equal(applyScheduledProgression(plan, [selected, held], levels, 999, (entry) => calls.push(entry)), false);
  assert.equal(applyScheduledProgression(plan, [selected, held], levels, 1000, (entry) => calls.push(entry)), true);
  assert.equal(applyScheduledProgression(plan, [selected, held], levels, 2000, (entry) => calls.push(entry)), false);
  assert.deepEqual(selected.profileData, { grade: "JSS 1", admissionNumber: "selected", classArm: "A" });
  assert.equal(held.profileData.grade, "Primary 6");
  assert.equal(plan.promoted, 1);
  assert.deepEqual(calls, entries);
});

test("manual changes, suspension, changed class order and cancellation cannot trigger stale promotions", () => {
  const manual = student("manual", "Primary 6");
  const suspended = student("suspended", "Primary 6");
  const reordered = student("reordered", "JSS 1");
  const members = [manual, suspended, reordered];
  const plan = { status: "scheduled", runAt: 1000, entries: progressionCandidates(members, levels) };
  changeSchoolGrade(manual, "JSS 1", 900);
  changeSchoolGrade(manual, "Primary 6", 901);
  suspended.status = "suspended";
  assert.equal(applyScheduledProgression({ ...plan, status: "cancelled" }, members, levels, 1000, assert.fail), false);
  assert.equal(applyScheduledProgression(plan, members, ["Primary 6", "JSS 1", "JSS 3"], 1000, assert.fail), true);
  assert.equal(plan.promoted, 0);
  assert.equal(plan.skipped, 3);
});
