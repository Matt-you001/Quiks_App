const key = (value) => String(value ?? "").trim().toLowerCase();
export const progressionError = (message, statusCode = 400) => Object.assign(new Error(message), { statusCode });
export const currentGrade = (student) => String(student?.profileData?.grade ?? "").trim();

export function nextSchoolGrade(levels, grade) {
  const index = levels.findIndex((level) => key(level) === key(grade));
  return index < 0 ? undefined : levels[index + 1];
}

export function progressionCandidates(members, levels) {
  return members.filter((m) => m.role === "student" && m.status === "active").flatMap((m) => {
    const from = currentGrade(m);
    const to = nextSchoolGrade(levels, from);
    return to ? [{ membershipId: m.membershipId, displayName: m.displayName, from, to, revision: m.gradeChangedAt ?? 0 }] : [];
  });
}

export function changeSchoolGrade(member, to, timestamp) {
  member.profileData = { ...member.profileData, grade: to };
  member.gradeChangedAt = timestamp;
}

export function applyScheduledProgression(plan, members, levels, now, audit) {
  if (!plan || plan.status !== "scheduled" || plan.runAt > now) return false;
  const byId = new Map(members.map((m) => [m.membershipId, m]));
  let promoted = 0;
  for (const entry of plan.entries) {
    const member = byId.get(entry.membershipId);
    if (!member || member.role !== "student" || member.status !== "active" ||
        currentGrade(member) !== entry.from || (member.gradeChangedAt ?? 0) !== entry.revision ||
        nextSchoolGrade(levels, entry.from) !== entry.to) continue;
    changeSchoolGrade(member, entry.to, now);
    audit(entry);
    promoted += 1;
  }
  plan.status = "completed";
  plan.completedAt = now;
  plan.promoted = promoted;
  plan.skipped = plan.entries.length - promoted;
  return true;
}
