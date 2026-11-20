import assert from "node:assert/strict";
import test from "node:test";
import { buildExamTimetablePlan, validateEditedExamTimetablePlan } from "./exam-timetable-planner.mjs";

const setup = { planningMode: "class", venueName: "Grade 6 Classroom", durationDays: 5, dailyStartTime: "09:00", dailyEndTime: "16:00" };

test("spreads examinations across the selected calendar dates using subject durations", () => {
  const plan = buildExamTimetablePlan({
    name: "Third Term Exams", className: "Grade 6", startDate: "2026-10-19", endDate: "2026-10-23", ...setup,
    subjects: [{ id: "math", name: "Mathematics", durationMinutes: 120 }, { id: "english", name: "English", durationMinutes: 90 }],
  });
  assert.equal(plan.schedule.length, 2);
  assert.deepEqual(plan.schedule.map(({ subject, date, startTime, endTime }) => ({ subject, date, startTime, endTime })), [
    { subject: "Mathematics", date: "2026-10-19", startTime: "09:00", endTime: "11:00" },
    { subject: "English", date: "2026-10-20", startTime: "09:00", endTime: "10:30" },
  ]);
});

test("rejects overlapping edited examination entries", () => {
  const plan = buildExamTimetablePlan({ name: "Exams", className: "Grade 6", startDate: "2026-10-19", endDate: "2026-10-23", ...setup, subjects: [{ id: "math", name: "Mathematics", durationMinutes: 60 }, { id: "english", name: "English", durationMinutes: 60 }] });
  const schedule = plan.schedule.map((entry, index) => ({ ...entry, date: "2026-10-19", startTime: index ? "09:30" : "09:00", endTime: index ? "10:30" : "10:00" }));
  assert.throws(() => validateEditedExamTimetablePlan({ ...plan, schedule }), /overlap/i);
});

test("requires the stated duration to match all calendar days in the date range", () => {
  assert.throws(() => buildExamTimetablePlan({ name: "Exams", className: "Grade 6", startDate: "2026-10-19", endDate: "2026-10-23", ...setup, durationDays: 4, subjects: [{ id: "math", name: "Mathematics", durationMinutes: 60 }] }), /5 included examination day/i);
});

test("includes Saturday and Sunday as examination dates", () => {
  const plan = buildExamTimetablePlan({ name: "Weekend Exams", className: "Grade 6", venueName: "Classroom", startDate: "2026-10-24", endDate: "2026-10-25", durationDays: 2, dailyStartTime: "09:00", dailyEndTime: "16:00", subjects: [{ id: "math", name: "Mathematics", durationMinutes: 60 }, { id: "english", name: "English", durationMinutes: 60 }] });
  assert.deepEqual(plan.schedule.map((entry) => entry.date), ["2026-10-24", "2026-10-25"]);
});

test("excludes dates switched off by the administrator", () => {
  const plan = buildExamTimetablePlan({ name: "Exams", className: "Grade 6", venueName: "Classroom", startDate: "2026-10-19", endDate: "2026-10-21", durationDays: 2, excludedDates: ["2026-10-20"], dailyStartTime: "09:00", dailyEndTime: "16:00", subjects: [{ id: "math", name: "Mathematics", durationMinutes: 60 }, { id: "english", name: "English", durationMinutes: 60 }] });
  assert.deepEqual(plan.schedule.map((entry) => entry.date), ["2026-10-19", "2026-10-21"]);
});

test("derives the number of daily papers from subjects, days and available hours", () => {
  const subjects = Array.from({ length: 7 }, (_, index) => ({ id: `subject-${index}`, name: `Subject ${index + 1}`, durationMinutes: 60 }));
  const plan = buildExamTimetablePlan({ name: "Exams", className: "Grade 6", venueName: "Classroom", startDate: "2026-10-19", endDate: "2026-10-21", durationDays: 3, dailyStartTime: "09:00", dailyEndTime: "16:00", subjects });
  const grouped = plan.schedule.reduce((result, entry) => ({ ...result, [entry.date]: (result[entry.date] || 0) + 1 }), {});
  const counts = Object.values(grouped).sort();
  assert.deepEqual(counts, [2, 2, 3]);
});

test("school mode allocates concurrent exams to suitable different venues", () => {
  const plan = buildExamTimetablePlan({ planningMode: "school", name: "School Exams", startDate: "2026-10-19", endDate: "2026-10-19", durationDays: 1, dailyStartTime: "09:00", dailyEndTime: "12:00", classes: [{ id: "jss1", name: "JSS 1", studentCount: 80 }, { id: "jss2", name: "JSS 2", studentCount: 35 }], venues: [{ id: "hall", name: "Main Hall", capacity: 100 }, { id: "room", name: "Room 4", capacity: 40 }], subjects: [{ id: "math1", name: "Mathematics", classId: "jss1", durationMinutes: 60 }, { id: "math2", name: "Mathematics", classId: "jss2", durationMinutes: 60 }] });
  assert.deepEqual(plan.schedule.map(({ startTime, venueName }) => ({ startTime, venueName })), [{ startTime: "09:00", venueName: "Main Hall" }, { startTime: "09:00", venueName: "Room 4" }]);
});

test("school mode rejects a class that cannot fit any venue", () => {
  assert.throws(() => buildExamTimetablePlan({ planningMode: "school", name: "School Exams", startDate: "2026-10-19", endDate: "2026-10-19", durationDays: 1, dailyStartTime: "09:00", dailyEndTime: "12:00", classes: [{ id: "jss1", name: "JSS 1", studentCount: 80 }], venues: [{ id: "room", name: "Room 4", capacity: 40 }], subjects: [{ id: "math1", name: "Mathematics", classId: "jss1", durationMinutes: 60 }] }), /No venue is large enough/i);
});
