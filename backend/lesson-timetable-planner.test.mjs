import test from "node:test";
import assert from "node:assert/strict";
import { buildLessonTimetablePlan, validateEditedLessonTimetablePlan } from "./lesson-timetable-planner.mjs";

const request = {
  name: "JSS 1 weekly lessons",
  className: "JSS 1",
  periodDurationMinutes: 30,
  days: {
    monday: { startTime: "08:00", endTime: "15:00", breaks: [{ name: "Morning break", startTime: "10:00", endTime: "10:30" }] },
    tuesday: { sameAsMonday: true },
    wednesday: { sameAsMonday: true },
    thursday: { sameAsMonday: true },
    friday: { startTime: "08:00", endTime: "13:00", breaks: [{ name: "Morning break", startTime: "10:00", endTime: "10:20" }] },
  },
  subjects: [
    { id: "maths", name: "Mathematics", weeklyMinutes: 150 },
    { id: "english", name: "English", weeklyMinutes: 150 },
    { id: "science", name: "Basic Science", weeklyMinutes: 90 },
  ],
};

test("lesson timetable copies Monday settings while allowing a shorter Friday", () => {
  const plan = buildLessonTimetablePlan(request, Date.UTC(2026, 9, 16));
  assert.equal(plan.days.find((day) => day.day === "tuesday").startTime, "08:00");
  assert.equal(plan.days.find((day) => day.day === "tuesday").breaks[0].endTime, "10:30");
  assert.equal(plan.days.find((day) => day.day === "friday").endTime, "13:00");
  assert.equal(plan.schedule.filter((entry) => entry.kind === "lesson").length, 11);
  assert.equal(plan.schedule.filter((entry) => entry.periodType === "double").length, 2);
  assert.equal(plan.subjects.find((subject) => subject.id === "maths").periodsPerWeek, 5);
  assert.equal(plan.subjects.find((subject) => subject.id === "maths").singlePeriodsPerWeek, 3);
  assert.equal(plan.schedule.filter((entry) => entry.kind === "break").length, 5);
  assert.deepEqual(
    [...new Set(plan.schedule.filter((entry) => entry.kind === "lesson").map((entry) => entry.day))].sort(),
    ["friday", "monday", "thursday", "tuesday", "wednesday"]
  );
});

test("lesson timetable rejects overlapping breaks and insufficient teaching time", () => {
  assert.throws(() => buildLessonTimetablePlan({ ...request, days: { ...request.days, monday: { ...request.days.monday, breaks: [{ startTime: "10:00", endTime: "10:30" }, { startTime: "10:20", endTime: "11:00" }] } } }), /must not overlap/);
  assert.throws(() => buildLessonTimetablePlan({ ...request, subjects: [{ name: "Mathematics", weeklyMinutes: 7500 }] }), /between one and 20/i);
});

test("lesson timetable validates weekly minutes and chooses double periods automatically", () => {
  assert.throws(() => buildLessonTimetablePlan({ ...request, subjects: [{ name: "Mathematics", weeklyMinutes: 100 }] }), /must be divisible/i);
  const plan = buildLessonTimetablePlan({ ...request, subjects: [{ name: "Mathematics", weeklyMinutes: 180 }] });
  assert.equal(plan.subjects[0].doublePeriodsPerWeek, 1);
  assert.equal(plan.schedule.filter((entry) => entry.periodType === "double").length, 1);
});

test("edited lesson timetables are recalculated and overlapping entries are rejected", () => {
  const plan = buildLessonTimetablePlan(request);
  const firstLesson = plan.schedule.find((entry) => entry.kind === "lesson");
  const edited = validateEditedLessonTimetablePlan({ ...plan, schedule: plan.schedule.map((entry) => entry.id === firstLesson.id ? { ...entry, title: "Civic Education", subject: "Civic Education" } : entry) });
  assert.ok(edited.subjects.some((subject) => subject.name === "Civic Education"));
  const secondLesson = plan.schedule.find((entry) => entry.kind === "lesson" && entry.day === firstLesson.day && entry.id !== firstLesson.id);
  assert.throws(() => validateEditedLessonTimetablePlan({ ...plan, schedule: plan.schedule.map((entry) => entry.id === secondLesson.id ? { ...entry, startTime: firstLesson.startTime, endTime: firstLesson.endTime } : entry) }), /overlapping/i);
});
