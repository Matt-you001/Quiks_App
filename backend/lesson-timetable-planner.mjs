const WEEKDAYS = ["monday", "tuesday", "wednesday", "thursday", "friday"];
const DAY_LABELS = Object.freeze({ monday: "Monday", tuesday: "Tuesday", wednesday: "Wednesday", thursday: "Thursday", friday: "Friday" });

function fail(message) {
  throw Object.assign(new Error(message), { statusCode: 400 });
}

function parseTime(value, label) {
  const match = String(value ?? "").trim().match(/^(\d{2}):(\d{2})$/);
  if (!match) fail(`${label} must use HH:MM time.`);
  const hour = Number(match[1]);
  const minute = Number(match[2]);
  if (hour > 23 || minute > 59) fail(`${label} is invalid.`);
  return hour * 60 + minute;
}

function formatTime(minutes) {
  return `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;
}

function normalizeBreaks(day, source, start, end) {
  const breaks = Array.isArray(source) ? source : [];
  if (breaks.length > 5) fail(`${DAY_LABELS[day]} can have at most five breaks.`);
  const normalized = breaks.map((entry, index) => {
    const breakStart = parseTime(entry.startTime, `${DAY_LABELS[day]} break ${index + 1} start`);
    const breakEnd = parseTime(entry.endTime, `${DAY_LABELS[day]} break ${index + 1} end`);
    if (breakEnd <= breakStart || breakStart < start || breakEnd > end) {
      fail(`${DAY_LABELS[day]} break ${index + 1} must fall inside the school day and end after it starts.`);
    }
    return {
      id: `${day}-break-${index + 1}`,
      name: String(entry.name ?? `Break ${index + 1}`).trim().slice(0, 80) || `Break ${index + 1}`,
      startTime: formatTime(breakStart),
      endTime: formatTime(breakEnd),
      startMinutes: breakStart,
      endMinutes: breakEnd,
    };
  }).sort((left, right) => left.startMinutes - right.startMinutes);
  for (let index = 1; index < normalized.length; index += 1) {
    if (normalized[index].startMinutes < normalized[index - 1].endMinutes) {
      fail(`${DAY_LABELS[day]} breaks must not overlap.`);
    }
  }
  return normalized;
}

function normalizeDay(day, source, monday) {
  const raw = day !== "monday" && source?.sameAsMonday ? monday : source;
  const enabled = raw?.enabled !== false;
  if (!enabled) return { day, label: DAY_LABELS[day], enabled: false, sameAsMonday: Boolean(source?.sameAsMonday), breaks: [], segments: [], availableMinutes: 0 };
  const start = parseTime(raw?.startTime, `${DAY_LABELS[day]} lesson start`);
  const end = parseTime(raw?.endTime, `${DAY_LABELS[day]} lesson end`);
  if (end <= start) fail(`${DAY_LABELS[day]} lesson end must be after its start.`);
  const breaks = normalizeBreaks(day, raw?.breaks, start, end);
  const segments = [];
  let cursor = start;
  for (const item of breaks) {
    if (item.startMinutes > cursor) segments.push({ start: cursor, end: item.startMinutes });
    cursor = item.endMinutes;
  }
  if (cursor < end) segments.push({ start: cursor, end });
  const availableMinutes = segments.reduce((total, segment) => total + segment.end - segment.start, 0);
  return {
    day,
    label: DAY_LABELS[day],
    enabled,
    sameAsMonday: Boolean(source?.sameAsMonday),
    startTime: formatTime(start),
    endTime: formatTime(end),
    breaks: breaks.map(({ startMinutes: _start, endMinutes: _end, ...entry }) => entry),
    segments,
    availableMinutes,
  };
}

function normalizeSubjects(source, periodDurationMinutes) {
  const subjects = (Array.isArray(source) ? source : []).map((entry, index) => ({
    id: String(entry.id ?? `subject-${index + 1}`).trim().slice(0, 80) || `subject-${index + 1}`,
    name: String(entry.name ?? "").trim().slice(0, 120),
    weeklyMinutes: Math.floor(Number(entry.weeklyMinutes)),
  })).filter((entry) => entry.name);
  if (!subjects.length) fail("Add at least one subject.");
  if (subjects.length > 30) fail("A lesson timetable can contain at most 30 subjects.");
  const names = new Set();
  for (const subject of subjects) {
    const key = subject.name.toLowerCase();
    if (names.has(key)) fail(`The subject “${subject.name}” was entered more than once.`);
    names.add(key);
    if (!Number.isInteger(subject.weeklyMinutes) || subject.weeklyMinutes < periodDurationMinutes || subject.weeklyMinutes > periodDurationMinutes * 20) {
      fail(`${subject.name} must receive between one and 20 lesson periods per week.`);
    }
    if (subject.weeklyMinutes % periodDurationMinutes !== 0) {
      fail(`${subject.name}'s weekly minutes must be divisible by the ${periodDurationMinutes}-minute lesson period.`);
    }
    const periodsPerWeek = subject.weeklyMinutes / periodDurationMinutes;
    // Double periods are an automatic layout choice, not another requirement
    // the administrator has to calculate. Higher-frequency subjects receive a
    // limited number of double blocks; every block still counts as two of the
    // subject's standard weekly periods.
    subject.doublePeriodsPerWeek = periodsPerWeek >= 5
      ? Math.min(Math.floor(periodsPerWeek / 2), Math.max(1, Math.floor(periodsPerWeek / 5)))
      : 0;
    subject.periodsPerWeek = periodsPerWeek;
    subject.singlePeriodsPerWeek = periodsPerWeek - subject.doublePeriodsPerWeek * 2;
  }
  return subjects;
}

export function buildLessonTimetablePlan(payload, now = Date.now()) {
  const name = String(payload.name ?? "").trim().slice(0, 160);
  const className = String(payload.className ?? "").trim().slice(0, 120);
  if (!name) fail("Enter a lesson timetable name.");
  if (!className) fail("Enter the class, grade or year group for this timetable.");
  const periodDurationMinutes = Math.floor(Number(payload.periodDurationMinutes));
  if (!Number.isInteger(periodDurationMinutes) || periodDurationMinutes < 10 || periodDurationMinutes > 120) {
    fail("Lesson period duration must be between 10 and 120 minutes.");
  }
  const mondaySource = payload.days?.monday;
  if (!mondaySource) fail("Configure Monday before generating the timetable.");
  const days = WEEKDAYS.map((day) => normalizeDay(day, payload.days?.[day], mondaySource));
  if (!days.some((day) => day.enabled)) fail("Enable at least one school day.");
  const subjects = normalizeSubjects(payload.subjects, periodDurationMinutes);
  const requiredMinutes = subjects.reduce((total, subject) => total + subject.weeklyMinutes, 0);
  const availableMinutes = days.reduce((total, day) => total + day.availableMinutes, 0);
  if (requiredMinutes > availableMinutes) {
    fail(`The subjects require ${requiredMinutes} minutes, but the configured week has only ${availableMinutes} teaching minutes.`);
  }

  const schedule = [];
  const dayStates = days.filter((day) => day.enabled).map((day) => ({
    day,
    segmentIndex: 0,
    cursor: day.segments[0]?.start ?? 0,
    scheduledMinutes: 0,
    lessonNumber: 0,
    lastSubjectId: null,
    subjectCounts: new Map(subjects.map((subject) => [subject.id, 0])),
  }));
  const taskGroups = subjects.map((subject) => [
    ...Array.from({ length: subject.doublePeriodsPerWeek }, () => ({ subject, periodType: "double", durationMinutes: periodDurationMinutes * 2, periodCount: 2 })),
    ...Array.from({ length: subject.singlePeriodsPerWeek }, () => ({ subject, periodType: "single", durationMinutes: periodDurationMinutes, periodCount: 1 })),
  ]);
  const maxBlocks = Math.max(...taskGroups.map((entries) => entries.length));
  const tasks = Array.from({ length: maxBlocks }, (_, round) => taskGroups
    .map((entries) => entries[round])
    .filter(Boolean)
    .sort((left, right) => right.durationMinutes - left.durationMinutes || left.subject.name.localeCompare(right.subject.name)))
    .flat();

  function findSlot(state, durationMinutes) {
    for (let segmentIndex = state.segmentIndex; segmentIndex < state.day.segments.length; segmentIndex += 1) {
      const segment = state.day.segments[segmentIndex];
      const start = segmentIndex === state.segmentIndex ? Math.max(state.cursor, segment.start) : segment.start;
      if (start + durationMinutes <= segment.end) return { segmentIndex, start, end: start + durationMinutes };
    }
    return null;
  }

  const unscheduledCounts = new Map();
  tasks.forEach((task, taskIndex) => {
    const { subject } = task;
    const candidates = dayStates.flatMap((state, dayIndex) => {
      const slot = findSlot(state, task.durationMinutes);
      return slot ? [{ state, slot, dayIndex }] : [];
    }).sort((left, right) => {
      const subjectDifference = (left.state.subjectCounts.get(subject.id) ?? 0) - (right.state.subjectCounts.get(subject.id) ?? 0);
      if (subjectDifference) return subjectDifference;
      const leftRepeat = left.state.lastSubjectId === subject.id ? 1 : 0;
      const rightRepeat = right.state.lastSubjectId === subject.id ? 1 : 0;
      if (leftRepeat !== rightRepeat) return leftRepeat - rightRepeat;
      if (left.state.scheduledMinutes !== right.state.scheduledMinutes) return left.state.scheduledMinutes - right.state.scheduledMinutes;
      const preferredDay = taskIndex % dayStates.length;
      return (left.dayIndex - preferredDay + dayStates.length) % dayStates.length - (right.dayIndex - preferredDay + dayStates.length) % dayStates.length;
    });
    const selected = candidates[0];
    if (!selected) {
      unscheduledCounts.set(subject.name, (unscheduledCounts.get(subject.name) ?? 0) + 1);
      return;
    }
    const { state, slot } = selected;
    state.lessonNumber += 1;
    state.segmentIndex = slot.segmentIndex;
    state.cursor = slot.end;
    state.scheduledMinutes += task.durationMinutes;
    state.lastSubjectId = subject.id;
    state.subjectCounts.set(subject.id, (state.subjectCounts.get(subject.id) ?? 0) + 1);
    schedule.push({
      id: `${state.day.day}-lesson-${state.lessonNumber}`,
      day: state.day.day,
      kind: "lesson",
      title: subject.name,
      subject: subject.name,
      startTime: formatTime(slot.start),
      endTime: formatTime(slot.end),
      durationMinutes: task.durationMinutes,
      periodType: task.periodType,
      periodCount: task.periodCount,
    });
  });

  if (unscheduledCounts.size) {
    const unscheduled = [...unscheduledCounts].map(([subject, count]) => `${subject}: ${count}`);
    fail(`Some lessons could not fit into the uninterrupted periods between breaks (${unscheduled.join(", ")}). Adjust the subject durations, lesson counts, school hours or breaks.`);
  }
  for (const day of days.filter((entry) => entry.enabled)) {
    for (const item of day.breaks) {
      schedule.push({ id: item.id, day: day.day, kind: "break", title: item.name, startTime: item.startTime, endTime: item.endTime, durationMinutes: parseTime(item.endTime, "Break end") - parseTime(item.startTime, "Break start") });
    }
  }

  const cleanDays = days.map(({ segments: _segments, ...day }) => day);
  schedule.sort((left, right) => WEEKDAYS.indexOf(left.day) - WEEKDAYS.indexOf(right.day) || left.startTime.localeCompare(right.startTime));
  return {
    version: 2,
    name,
    className,
    periodDurationMinutes,
    days: cleanDays,
    subjects,
    schedule,
    requiredLessonMinutes: requiredMinutes,
    availableTeachingMinutes: availableMinutes,
    unusedTeachingMinutes: availableMinutes - requiredMinutes,
    generatedAt: new Date(now).toISOString(),
  };
}

export const LESSON_TIMETABLE_WEEKDAYS = WEEKDAYS;

export function validateEditedLessonTimetablePlan(source, now = Date.now()) {
  const plan = source && typeof source === "object" ? source : {};
  const name = String(plan.name ?? "").trim().slice(0, 160);
  const className = String(plan.className ?? "").trim().slice(0, 120);
  const periodDurationMinutes = Math.floor(Number(plan.periodDurationMinutes));
  if (!name || !className) fail("The timetable name and class are required.");
  if (!Number.isInteger(periodDurationMinutes) || periodDurationMinutes < 10 || periodDurationMinutes > 120) fail("Lesson period duration must be between 10 and 120 minutes.");
  const days = Array.isArray(plan.days) ? plan.days : [];
  const dayMap = new Map(days.map((day) => [day.day, day]));
  if (!WEEKDAYS.every((day) => dayMap.has(day))) fail("The edited timetable must retain Monday to Friday setup information.");
  const schedule = (Array.isArray(plan.schedule) ? plan.schedule : []).map((entry, index) => {
    const day = String(entry.day ?? "");
    const kind = entry.kind === "break" ? "break" : "lesson";
    const title = String(entry.title ?? entry.subject ?? "").trim().slice(0, 120);
    if (!WEEKDAYS.includes(day) || !title) fail(`Timetable entry ${index + 1} needs a valid day and title.`);
    const daySetup = dayMap.get(day);
    if (!daySetup?.enabled) fail(`${DAY_LABELS[day]} is not enabled as a school day.`);
    const start = parseTime(entry.startTime, `${DAY_LABELS[day]} ${title} start`);
    const end = parseTime(entry.endTime, `${DAY_LABELS[day]} ${title} end`);
    const dayStart = parseTime(daySetup.startTime, `${DAY_LABELS[day]} lesson start`);
    const dayEnd = parseTime(daySetup.endTime, `${DAY_LABELS[day]} lesson end`);
    if (end <= start || start < dayStart || end > dayEnd) fail(`${DAY_LABELS[day]} ${title} must fall inside the school day and end after it starts.`);
    const durationMinutes = end - start;
    if (kind === "lesson" && durationMinutes !== periodDurationMinutes && durationMinutes !== periodDurationMinutes * 2) {
      fail(`${title} on ${DAY_LABELS[day]} must be one ${periodDurationMinutes}-minute period or one ${periodDurationMinutes * 2}-minute double period.`);
    }
    return {
      id: String(entry.id ?? `${day}-${kind}-${index + 1}`).trim().slice(0, 120) || `${day}-${kind}-${index + 1}`,
      day,
      kind,
      title,
      ...(kind === "lesson" ? { subject: title, periodType: durationMinutes === periodDurationMinutes * 2 ? "double" : "single", periodCount: durationMinutes === periodDurationMinutes * 2 ? 2 : 1 } : {}),
      startTime: formatTime(start),
      endTime: formatTime(end),
      durationMinutes,
      _start: start,
      _end: end,
    };
  });
  if (schedule.length > 250) fail("A lesson timetable can contain at most 250 entries.");
  for (const day of WEEKDAYS) {
    const entries = schedule.filter((entry) => entry.day === day).sort((left, right) => left._start - right._start);
    for (let index = 1; index < entries.length; index += 1) {
      if (entries[index]._start < entries[index - 1]._end) fail(`${DAY_LABELS[day]} has overlapping timetable entries.`);
    }
  }
  const lessons = schedule.filter((entry) => entry.kind === "lesson");
  if (!lessons.length) fail("Keep at least one lesson in the timetable.");
  const subjectMap = new Map();
  for (const lesson of lessons) {
    const key = lesson.title.toLowerCase();
    const subject = subjectMap.get(key) ?? { id: `subject-${subjectMap.size + 1}`, name: lesson.title, weeklyMinutes: 0, doublePeriodsPerWeek: 0, periodsPerWeek: 0, singlePeriodsPerWeek: 0 };
    subject.weeklyMinutes += lesson.durationMinutes;
    subject.periodsPerWeek += lesson.periodCount;
    if (lesson.periodType === "double") subject.doublePeriodsPerWeek += 1;
    else subject.singlePeriodsPerWeek += 1;
    subjectMap.set(key, subject);
  }
  const availableTeachingMinutes = days.reduce((total, day) => total + (day.enabled ? Number(day.availableMinutes) || 0 : 0), 0);
  const requiredLessonMinutes = lessons.reduce((total, lesson) => total + lesson.durationMinutes, 0);
  return {
    version: 2,
    name,
    className,
    periodDurationMinutes,
    days,
    subjects: [...subjectMap.values()],
    schedule: schedule.map(({ _start, _end, ...entry }) => entry),
    requiredLessonMinutes,
    availableTeachingMinutes,
    unusedTeachingMinutes: Math.max(0, availableTeachingMinutes - requiredLessonMinutes),
    generatedAt: String(plan.generatedAt || new Date(now).toISOString()),
    updatedAt: new Date(now).toISOString(),
  };
}
