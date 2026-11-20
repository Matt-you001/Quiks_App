function badRequest(message) { throw Object.assign(new Error(message), { statusCode: 400 }); }
function minutes(value, label) {
  const match = String(value || "").match(/^(\d{2}):(\d{2})$/);
  if (!match || Number(match[1]) > 23 || Number(match[2]) > 59) badRequest(`Select a valid ${label.toLowerCase()}.`);
  return Number(match[1]) * 60 + Number(match[2]);
}
function timeValue(total) { return `${String(Math.floor(total / 60)).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`; }
function parseDate(value, label) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(value || ""))) badRequest(`Select the ${label.toLowerCase()} from the calendar.`);
  const date = new Date(`${value}T12:00:00Z`);
  if (!Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== value) badRequest(`Choose a valid ${label.toLowerCase()}.`);
  return date;
}
function examinationDates(start, end) {
  const result = [];
  for (let date = new Date(start); date <= end; date = new Date(date.getTime() + 86400000)) result.push(date.toISOString().slice(0, 10));
  return result;
}
function normalizeNamedCounts(items, label, countLabel) {
  const rows = (items || []).map((item, index) => ({ id: String(item.id || `${label}-${index + 1}`), name: String(item.name || "").trim(), [countLabel]: Number(item[countLabel]) }));
  if (!rows.length || rows.some((item) => !item.name || !Number.isInteger(item[countLabel]) || item[countLabel] < 1)) badRequest(`Enter every ${label} name and a valid ${countLabel === "studentCount" ? "number of students" : "capacity"}.`);
  if (new Set(rows.map((item) => item.id)).size !== rows.length) badRequest(`${label[0].toUpperCase() + label.slice(1)} identifiers must be unique.`);
  return rows;
}
function overlaps(start, end, booking) { return start < booking.endMinute && end > booking.startMinute; }

function normalizedSetup(input) {
  const name = String(input.name || "").trim();
  if (!name) badRequest("Enter the examination timetable name.");
  const planningMode = input.planningMode === "school" ? "school" : "class";
  const start = parseDate(input.startDate, "Start date"); const end = parseDate(input.endDate, "End date");
  if (end < start) badRequest("The examination end date cannot be before the start date.");
  if ((end - start) / 86400000 > 62) badRequest("Keep one examination timetable within a 63-day date range.");
  const allDates = examinationDates(start, end);
  const excludedDates = [...new Set((Array.isArray(input.excludedDates) ? input.excludedDates : []).map(String))];
  if (excludedDates.some((date) => !allDates.includes(date))) badRequest("An excluded date falls outside the selected examination period.");
  const dates = allDates.filter((date) => !excludedDates.includes(date));
  const durationDays = Number(input.durationDays);
  if (!Number.isInteger(durationDays) || durationDays < 1 || durationDays > 63) badRequest("Enter the number of examination days.");
  if (!dates.length) badRequest("Include at least one examination date.");
  if (dates.length !== durationDays) badRequest(`There are ${dates.length} included examination day(s), but the examination duration is ${durationDays}. Adjust the duration or included dates.`);
  const dailyStart = minutes(input.dailyStartTime, "Daily start time"); const dailyEnd = minutes(input.dailyEndTime, "Daily end time");
  if (dailyEnd <= dailyStart) badRequest("The daily examination end time must be after the start time.");

  let className = String(input.className || "").trim(); let classes; let venues;
  if (planningMode === "class") {
    if (!className) badRequest("Enter the class, grade or year group.");
    const venueName = String(input.venueName || "").trim();
    if (!venueName) badRequest("Enter the examination venue.");
    classes = [{ id: "single-class", name: className, studentCount: 1 }];
    venues = [{ id: "fixed-venue", name: venueName, capacity: Number.MAX_SAFE_INTEGER }];
  } else {
    className = "Whole school";
    classes = normalizeNamedCounts(input.classes, "class", "studentCount");
    venues = normalizeNamedCounts(input.venues, "venue", "capacity");
    for (const schoolClass of classes) if (!venues.some((venue) => venue.capacity >= schoolClass.studentCount)) badRequest(`No venue is large enough for ${schoolClass.name} (${schoolClass.studentCount} students).`);
  }
  const classById = new Map(classes.map((item) => [item.id, item]));
  const subjects = (input.subjects || []).map((subject, index) => {
    const classId = planningMode === "class" ? "single-class" : String(subject.classId || "");
    return { id: String(subject.id || `subject-${index + 1}`), name: String(subject.name || "").trim(), durationMinutes: Number(subject.durationMinutes), classId, className: classById.get(classId)?.name || "" };
  });
  if (!subjects.length || subjects.some((subject) => !subject.name || !subject.className || !Number.isInteger(subject.durationMinutes) || subject.durationMinutes < 15 || subject.durationMinutes > 480 || subject.durationMinutes % 15 !== 0)) badRequest(planningMode === "school" ? "Enter every subject, choose its class, and use a duration between 15 and 480 minutes in 15-minute steps." : "Enter every subject and a duration between 15 and 480 minutes, in 15-minute steps.");
  if (subjects.some((subject) => subject.durationMinutes > dailyEnd - dailyStart)) badRequest("A subject duration cannot exceed the available examination hours in one day.");
  return { version: 3, planningMode, name, className, venueName: planningMode === "class" ? venues[0].name : null, classes, venues, startDate: input.startDate, endDate: input.endDate, durationDays, excludedDates, dailyStartTime: timeValue(dailyStart), dailyEndTime: timeValue(dailyEnd), dates, subjects, dailyStart, dailyEnd };
}

function findPlacement(setup, subject, bookings) {
  const schoolClass = setup.classes.find((item) => item.id === subject.classId);
  const suitableVenues = setup.venues.filter((venue) => venue.capacity >= schoolClass.studentCount).sort((a, b) => a.capacity - b.capacity || a.name.localeCompare(b.name));
  const candidates = [];
  for (const date of setup.dates) {
    const dateBookings = bookings.filter((booking) => booking.date === date);
    for (let startMinute = setup.dailyStart; startMinute + subject.durationMinutes <= setup.dailyEnd; startMinute += 15) {
      const endMinute = startMinute + subject.durationMinutes;
      if (dateBookings.some((booking) => booking.classId === subject.classId && overlaps(startMinute, endMinute, booking))) continue;
      const venue = suitableVenues.find((candidate) => !dateBookings.some((booking) => booking.venueId === candidate.id && overlaps(startMinute, endMinute, booking)));
      if (venue) { candidates.push({ date, startMinute, endMinute, venue, dailyCount: dateBookings.length, classDailyCount: dateBookings.filter((booking) => booking.classId === subject.classId).length }); break; }
    }
  }
  return candidates.sort((a, b) => a.classDailyCount - b.classDailyCount || a.dailyCount - b.dailyCount || a.date.localeCompare(b.date) || a.startMinute - b.startMinute)[0] || null;
}

export function buildExamTimetablePlan(input) {
  const setup = normalizedSetup(input); const bookings = []; const schedule = [];
  const ordered = [...setup.subjects].sort((a, b) => {
    const aCount = setup.classes.find((item) => item.id === a.classId)?.studentCount || 0; const bCount = setup.classes.find((item) => item.id === b.classId)?.studentCount || 0;
    return bCount - aCount || b.durationMinutes - a.durationMinutes;
  });
  for (const subject of ordered) {
    const placement = findPlacement(setup, subject, bookings);
    if (!placement) badRequest(`There is no clash-free venue and time for ${subject.className} — ${subject.name}. Add examination days, extend daily hours, or add a suitable venue.`);
    const entry = { id: `${subject.id}-${placement.date}`, date: placement.date, title: `${subject.name} Examination`, subject: subject.name, classId: subject.classId, className: subject.className, studentCount: setup.classes.find((item) => item.id === subject.classId).studentCount, venueId: placement.venue.id, venueName: placement.venue.name, startTime: timeValue(placement.startMinute), endTime: timeValue(placement.endMinute), durationMinutes: subject.durationMinutes };
    bookings.push({ date: entry.date, classId: entry.classId, venueId: entry.venueId, startMinute: placement.startMinute, endMinute: placement.endMinute }); schedule.push(entry);
  }
  const { dailyStart: _start, dailyEnd: _end, dates: _dates, ...plan } = setup;
  return { ...plan, schedule: schedule.sort((a, b) => a.date.localeCompare(b.date) || a.startTime.localeCompare(b.startTime) || a.className.localeCompare(b.className)), generatedAt: new Date().toISOString() };
}

export function validateEditedExamTimetablePlan(input) {
  const setup = normalizedSetup(input); const allowedDates = new Set(setup.dates); const classById = new Map(setup.classes.map((item) => [item.id, item])); const venueById = new Map(setup.venues.map((item) => [item.id, item]));
  const schedule = (input.schedule || []).map((entry, index) => {
    const date = parseDate(entry.date, `Entry ${index + 1} date`).toISOString().slice(0, 10); const subject = String(entry.subject || entry.title || "").trim();
    const start = minutes(entry.startTime, `Entry ${index + 1} start time`); const end = minutes(entry.endTime, `Entry ${index + 1} end time`);
    const classId = setup.planningMode === "class" ? "single-class" : String(entry.classId || ""); const venueId = setup.planningMode === "class" ? "fixed-venue" : String(entry.venueId || "");
    const schoolClass = classById.get(classId); const venue = venueById.get(venueId);
    if (!subject || !schoolClass || !venue || end <= start) badRequest(`Entry ${index + 1} needs a valid subject, class, venue, and end time after its start time.`);
    if (venue.capacity < schoolClass.studentCount) badRequest(`${venue.name} is too small for ${schoolClass.name}.`);
    if (!allowedDates.has(date)) badRequest(`${date} is outside the selected examination period.`);
    if (start < setup.dailyStart || end > setup.dailyEnd) badRequest(`Entry ${index + 1} must remain inside the daily examination hours.`);
    return { id: String(entry.id || `exam-${index + 1}`), date, title: String(entry.title || `${subject} Examination`).trim(), subject, classId, className: schoolClass.name, studentCount: schoolClass.studentCount, venueId, venueName: venue.name, startTime: timeValue(start), endTime: timeValue(end), durationMinutes: end - start, startMinute: start, endMinute: end };
  }).sort((a, b) => a.date.localeCompare(b.date) || a.startTime.localeCompare(b.startTime));
  for (let left = 0; left < schedule.length; left += 1) for (let right = left + 1; right < schedule.length; right += 1) {
    const a = schedule[left]; const b = schedule[right]; if (a.date !== b.date || !overlaps(a.startMinute, a.endMinute, b)) continue;
    if (a.classId === b.classId) badRequest(`${a.className} has overlapping examinations on ${a.date}.`);
    if (a.venueId === b.venueId) badRequest(`${a.venueName} has overlapping examinations on ${a.date}.`);
  }
  const cleanSchedule = schedule.map(({ startMinute: _startMinute, endMinute: _endMinute, ...entry }) => entry);
  const { dailyStart: _start, dailyEnd: _end, dates: _dates, ...plan } = setup;
  return { ...plan, schedule: cleanSchedule, generatedAt: input.generatedAt || new Date().toISOString(), updatedAt: new Date().toISOString() };
}
