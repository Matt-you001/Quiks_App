import { useEffect, useMemo, useState } from "react";
import { Alert, Pressable, ScrollView, StyleSheet, Switch, Text, TextInput, View } from "react-native";
import { generateSchoolLessonTimetable, updateSchoolLessonTimetable } from "../services/ai";
import { palette } from "../lib/theme";
import type {
  SchoolAdministrationSummary,
  SchoolLessonTimetableBreak,
  SchoolLessonTimetableCreateRequest,
  SchoolLessonTimetableDayCode,
  SchoolLessonTimetablePlan,
  SchoolLessonTimetableScheduleEntry,
} from "../types/app";

const DAYS: Array<{ code: SchoolLessonTimetableDayCode; label: string }> = [
  { code: "monday", label: "Monday" },
  { code: "tuesday", label: "Tuesday" },
  { code: "wednesday", label: "Wednesday" },
  { code: "thursday", label: "Thursday" },
  { code: "friday", label: "Friday" },
];

type BreakDraft = SchoolLessonTimetableBreak & { id: string };
type DayDraft = { enabled: boolean; sameAsMonday: boolean; startTime: string; endTime: string; breaks: BreakDraft[] };
type SubjectDraft = { id: string; name: string; weeklyMinutes: string };

function defaultBreak(day: SchoolLessonTimetableDayCode, index: number): BreakDraft {
  return { id: `${day}-break-${index + 1}`, name: index === 0 ? "Morning break" : `Break ${index + 1}`, startTime: index === 0 ? "10:00" : "12:30", endTime: index === 0 ? "10:30" : "13:00" };
}

function initialDays(): Record<SchoolLessonTimetableDayCode, DayDraft> {
  return {
    monday: { enabled: true, sameAsMonday: false, startTime: "08:00", endTime: "15:00", breaks: [defaultBreak("monday", 0)] },
    tuesday: { enabled: true, sameAsMonday: true, startTime: "08:00", endTime: "15:00", breaks: [defaultBreak("tuesday", 0)] },
    wednesday: { enabled: true, sameAsMonday: true, startTime: "08:00", endTime: "15:00", breaks: [defaultBreak("wednesday", 0)] },
    thursday: { enabled: true, sameAsMonday: true, startTime: "08:00", endTime: "15:00", breaks: [defaultBreak("thursday", 0)] },
    friday: { enabled: true, sameAsMonday: false, startTime: "08:00", endTime: "13:00", breaks: [{ ...defaultBreak("friday", 0), endTime: "10:20" }] },
  };
}

function blankSubject(index: number): SubjectDraft {
  return { id: `subject-${Date.now()}-${index}`, name: "", weeklyMinutes: "120" };
}

function subjectAllocationSummary(subject: SubjectDraft, rawPeriodDuration: string) {
  const periodDuration = Number(rawPeriodDuration);
  const weeklyMinutes = Number(subject.weeklyMinutes);
  if (!Number.isInteger(periodDuration) || periodDuration <= 0 || !Number.isInteger(weeklyMinutes) || weeklyMinutes <= 0) return "Enter valid minutes to calculate the weekly allocation.";
  if (weeklyMinutes % periodDuration !== 0) return `Weekly minutes must be divisible by ${periodDuration}.`;
  const periods = weeklyMinutes / periodDuration;
  return `${periods} standard period(s) per week. Quiks may combine adjacent periods into a double period where appropriate.`;
}

function planToDayDrafts(plan: SchoolLessonTimetablePlan): Record<SchoolLessonTimetableDayCode, DayDraft> {
  const next = initialDays();
  for (const day of plan.days) {
    next[day.day] = {
      enabled: day.enabled,
      sameAsMonday: Boolean(day.sameAsMonday),
      startTime: day.startTime ?? "08:00",
      endTime: day.endTime ?? "15:00",
      breaks: day.breaks.map((entry, index) => ({ ...entry, id: entry.id ?? `${day.day}-break-${index + 1}` })),
    };
  }
  return next;
}

export function SchoolLessonTimetablePlanner({
  schoolId,
  timetables,
  onSaved,
}: {
  schoolId: string;
  timetables: SchoolAdministrationSummary["timetables"];
  onSaved: () => void | Promise<void>;
}) {
  const lessonTimetables = timetables.filter((item) => item.timetableType === "lesson" && item.lessonPlanner);
  const [name, setName] = useState("");
  const [className, setClassName] = useState("");
  const [periodDurationMinutes, setPeriodDurationMinutes] = useState("40");
  const [days, setDays] = useState(initialDays);
  const [subjects, setSubjects] = useState<SubjectDraft[]>([blankSubject(0)]);
  const [selectedTimetableId, setSelectedTimetableId] = useState(lessonTimetables[0]?.id ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [editing, setEditing] = useState(false);
  const [editSchedule, setEditSchedule] = useState<SchoolLessonTimetableScheduleEntry[]>([]);

  const selectedPlan = lessonTimetables.find((item) => item.id === selectedTimetableId)?.lessonPlanner ?? null;
  useEffect(() => {
    setEditing(false);
    setEditSchedule(selectedPlan?.schedule.map((entry) => ({ ...entry })) ?? []);
  }, [selectedTimetableId, selectedPlan]);
  const requestedMinutes = useMemo(() => subjects.reduce((total, subject) => {
    const weeklyMinutes = Number(subject.weeklyMinutes);
    return total + (Number.isFinite(weeklyMinutes) ? weeklyMinutes : 0);
  }, 0), [subjects]);

  function updateDay(day: SchoolLessonTimetableDayCode, patch: Partial<DayDraft>) {
    setDays((current) => ({ ...current, [day]: { ...current[day], ...patch } }));
  }

  function setBreakCount(day: SchoolLessonTimetableDayCode, rawCount: string) {
    const count = Math.max(0, Math.min(5, Math.floor(Number(rawCount) || 0)));
    setDays((current) => {
      const existing = current[day].breaks;
      const breaks = Array.from({ length: count }, (_, index) => existing[index] ?? defaultBreak(day, index));
      return { ...current, [day]: { ...current[day], breaks } };
    });
  }

  function updateBreak(day: SchoolLessonTimetableDayCode, id: string, patch: Partial<BreakDraft>) {
    setDays((current) => ({
      ...current,
      [day]: { ...current[day], breaks: current[day].breaks.map((entry) => entry.id === id ? { ...entry, ...patch } : entry) },
    }));
  }

  function updateSubject(id: string, patch: Partial<SubjectDraft>) {
    setSubjects((current) => current.map((subject) => subject.id === id ? { ...subject, ...patch } : subject));
  }

  async function generate() {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      const normalizedSubjects: SchoolLessonTimetableCreateRequest["subjects"] = subjects.filter((subject) => subject.name.trim()).map((subject) => ({
        id: subject.id,
        name: subject.name.trim(),
        weeklyMinutes: Number(subject.weeklyMinutes),
      }));
      const requestDays = Object.fromEntries(DAYS.map(({ code }) => [code, {
        enabled: days[code].enabled,
        sameAsMonday: code === "monday" ? false : days[code].sameAsMonday,
        startTime: days[code].startTime,
        endTime: days[code].endTime,
        breaks: days[code].breaks.map(({ id: _id, ...entry }) => entry),
      }])) as SchoolLessonTimetableCreateRequest["days"];
      const response = await generateSchoolLessonTimetable({ schoolId, name: name.trim(), className: className.trim(), periodDurationMinutes: Number(periodDurationMinutes), days: requestDays, subjects: normalizedSubjects });
      setSelectedTimetableId(response.id);
      await onSaved();
      Alert.alert("Lesson timetable generated", "The weekly timetable was generated and saved. Review every period before using or publishing it.");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Unable to generate the lesson timetable.");
    } finally {
      setBusy(false);
    }
  }

  function loadTemplate(plan: SchoolLessonTimetablePlan) {
    setName(`${plan.name} copy`);
    setClassName(plan.className);
    setPeriodDurationMinutes(String(plan.periodDurationMinutes));
    setDays(planToDayDrafts(plan));
    setSubjects(plan.subjects.map((subject) => ({ id: subject.id, name: subject.name, weeklyMinutes: String(subject.weeklyMinutes) })));
    setError("");
  }

  function updateEditedEntry(id: string, patch: Partial<SchoolLessonTimetableScheduleEntry>) {
    setEditSchedule((current) => current.map((entry) => entry.id === id ? { ...entry, ...patch } : entry));
  }

  function addEditedLesson(day: SchoolLessonTimetableDayCode) {
    const daySetup = selectedPlan?.days.find((entry) => entry.day === day);
    const startTime = daySetup?.startTime ?? "08:00";
    const [hour, minute] = startTime.split(":").map(Number);
    const endTotal = hour * 60 + minute + (selectedPlan?.periodDurationMinutes ?? 40);
    const endTime = `${String(Math.floor(endTotal / 60)).padStart(2, "0")}:${String(endTotal % 60).padStart(2, "0")}`;
    setEditSchedule((current) => [...current, { id: `${day}-edited-${Date.now()}`, day, kind: "lesson", title: "New lesson", subject: "New lesson", startTime, endTime, durationMinutes: selectedPlan?.periodDurationMinutes ?? 40, periodType: "single", periodCount: 1 }]);
  }

  async function saveEditedTimetable() {
    if (!selectedPlan || !selectedTimetableId || busy) return;
    setBusy(true); setError("");
    try {
      await updateSchoolLessonTimetable({ schoolId, timetableId: selectedTimetableId, plan: { ...selectedPlan, schedule: editSchedule } });
      await onSaved();
      setEditing(false);
      Alert.alert("Timetable saved", "The edited lesson timetable has been validated and saved.");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Unable to save the edited timetable.");
    } finally { setBusy(false); }
  }

  return <View style={styles.section}>
    <Text style={styles.heading}>School lesson timetable planner</Text>
    <Text style={styles.copy}>Build one weekly timetable for a class, grade or year group. Quiks fits the requested lessons around the school day and breaks. Review the generated timetable before use.</Text>
    <View style={styles.row}>
      <TextInput style={[styles.input, styles.flex]} value={name} onChangeText={setName} placeholder="Timetable name, e.g. First Term 2026"/>
      <TextInput style={[styles.input, styles.flex]} value={className} onChangeText={setClassName} placeholder="Class, grade or year group"/>
      <View style={styles.periodDuration}><Text style={styles.smallLabel}>Lesson period duration</Text><TextInput style={styles.input} value={periodDurationMinutes} onChangeText={setPeriodDurationMinutes} keyboardType="number-pad" placeholder="Minutes"/></View>
    </View>

    <Text style={styles.subheading}>School day and breaks</Text>
    <Text style={styles.copy}>Configure Monday first. Then choose which other days should use Monday’s lesson hours and break setup.</Text>
    {DAYS.map(({ code, label }) => {
      const draft = days[code];
      const inheritsMonday = code !== "monday" && draft.sameAsMonday;
      return <View key={code} style={styles.dayCard}>
        <View style={styles.between}>
          <Text style={styles.dayTitle}>{label}</Text>
          <View style={styles.switchLine}><Text style={styles.smallLabel}>School day</Text><Switch value={draft.enabled} onValueChange={(enabled) => updateDay(code, { enabled })}/></View>
        </View>
        {code !== "monday" && draft.enabled ? <View style={styles.switchLine}><Switch value={draft.sameAsMonday} onValueChange={(sameAsMonday) => updateDay(code, { sameAsMonday })}/><Text style={styles.copyInline}>Use Monday’s hours and breaks</Text></View> : null}
        {draft.enabled && !inheritsMonday ? <>
          <View style={styles.row}>
            <View style={styles.flex}><Text style={styles.smallLabel}>Lessons start</Text><TextInput style={styles.input} value={draft.startTime} onChangeText={(startTime) => updateDay(code, { startTime })} placeholder="08:00"/></View>
            <View style={styles.flex}><Text style={styles.smallLabel}>Lessons end</Text><TextInput style={styles.input} value={draft.endTime} onChangeText={(endTime) => updateDay(code, { endTime })} placeholder="15:00"/></View>
            <View style={styles.breakCount}><Text style={styles.smallLabel}>Number of breaks</Text><TextInput style={styles.input} value={String(draft.breaks.length)} onChangeText={(value) => setBreakCount(code, value)} keyboardType="number-pad"/></View>
          </View>
          {draft.breaks.map((entry, index) => <View key={entry.id} style={styles.breakRow}>
            <TextInput style={[styles.input, styles.breakName]} value={entry.name} onChangeText={(name) => updateBreak(code, entry.id, { name })} placeholder={`Break ${index + 1} name`}/>
            <TextInput style={[styles.input, styles.timeInput]} value={entry.startTime} onChangeText={(startTime) => updateBreak(code, entry.id, { startTime })} placeholder="Starts HH:MM"/>
            <TextInput style={[styles.input, styles.timeInput]} value={entry.endTime} onChangeText={(endTime) => updateBreak(code, entry.id, { endTime })} placeholder="Ends HH:MM"/>
          </View>)}
        </> : null}
      </View>;
    })}

    <Text style={styles.subheading}>Class subjects</Text>
    <Text style={styles.copy}>Enter each subject’s total minutes per week. Quiks converts that time into lesson periods using the standard duration above and automatically uses a double period where a longer continuous block is helpful. You can change the generated arrangement afterwards.</Text>
    {subjects.map((subject, index) => <View key={subject.id} style={styles.subjectRow}>
      <TextInput style={[styles.input, styles.subjectName]} value={subject.name} onChangeText={(name) => updateSubject(subject.id, { name })} placeholder={`Subject ${index + 1}`}/>
      <View style={styles.subjectNumber}><Text style={styles.smallLabel}>Minutes per week</Text><TextInput style={styles.input} value={subject.weeklyMinutes} onChangeText={(weeklyMinutes) => updateSubject(subject.id, { weeklyMinutes })} keyboardType="number-pad" placeholder="e.g. 150"/></View>
      <Pressable style={styles.remove} onPress={() => setSubjects((current) => current.length === 1 ? current : current.filter((entry) => entry.id !== subject.id))}><Text style={styles.removeText}>Remove</Text></Pressable>
      <Text style={styles.allocation}>{subjectAllocationSummary(subject, periodDurationMinutes)}</Text>
    </View>)}
    <Pressable style={styles.secondary} onPress={() => setSubjects((current) => [...current, blankSubject(current.length)])}><Text style={styles.secondaryText}>Add subject</Text></Pressable>
    <Text style={styles.capacity}>Requested lesson time: {requestedMinutes.toLocaleString()} minutes per week</Text>
    {error ? <Text style={styles.error}>{error}</Text> : null}
    <Pressable disabled={busy} style={[styles.primary, busy && styles.disabled]} onPress={() => void generate()}><Text style={styles.primaryText}>{busy ? "Generating…" : "Generate lesson timetable"}</Text></Pressable>

    <Text style={styles.subheading}>Saved lesson timetables</Text>
    {lessonTimetables.length === 0 ? <Text style={styles.copy}>No generated lesson timetable yet.</Text> : lessonTimetables.map((item) => <Pressable key={item.id} style={[styles.savedChoice, selectedTimetableId === item.id && styles.savedChoiceActive]} onPress={() => setSelectedTimetableId(item.id)}><Text style={selectedTimetableId === item.id ? styles.savedChoiceTextActive : styles.savedChoiceText}>{item.name} · {item.lessonPlanner?.className}</Text></Pressable>)}
    {selectedPlan ? <View style={styles.preview}>
      <View style={styles.between}><View><Text style={styles.dayTitle}>{selectedPlan.name}</Text><Text style={styles.copyInline}>{selectedPlan.className} · {selectedPlan.periodDurationMinutes}-minute periods · {selectedPlan.unusedTeachingMinutes} open minute(s)</Text></View><View style={styles.actionRow}><Pressable style={styles.secondarySmall} onPress={() => loadTemplate(selectedPlan)}><Text style={styles.secondaryText}>Use as template</Text></Pressable><Pressable style={styles.secondarySmall} onPress={() => { setEditSchedule(selectedPlan.schedule.map((entry) => ({ ...entry }))); setEditing((value) => !value); }}><Text style={styles.secondaryText}>{editing ? "Cancel editing" : "Edit timetable"}</Text></Pressable></View></View>
      {editing ? <Text style={styles.editHelp}>Edit a lesson’s subject and start/end times, remove lessons, or add a new lesson. Breaks remain fixed from the school-day setup. A lesson must remain one standard period or one double period, and entries cannot overlap.</Text> : null}
      <ScrollView horizontal contentContainerStyle={styles.weekGrid}>
        {DAYS.map(({ code, label }) => {
          const entries = (editing ? editSchedule : selectedPlan.schedule).filter((entry) => entry.day === code).sort((left, right) => left.startTime.localeCompare(right.startTime));
          return <View key={code} style={styles.dayColumn}><Text style={styles.columnTitle}>{label}</Text>{entries.length ? entries.map((entry) => editing && entry.kind === "lesson" ? <View key={entry.id} style={styles.editPeriod}><TextInput style={styles.editInput} value={entry.title} onChangeText={(title) => updateEditedEntry(entry.id, { title, subject: title })} placeholder="Subject"/><View style={styles.editTimeRow}><TextInput style={[styles.editInput, styles.editTime]} value={entry.startTime} onChangeText={(startTime) => updateEditedEntry(entry.id, { startTime })} placeholder="08:00"/><TextInput style={[styles.editInput, styles.editTime]} value={entry.endTime} onChangeText={(endTime) => updateEditedEntry(entry.id, { endTime })} placeholder="08:40"/></View><Pressable style={styles.removeLesson} onPress={() => setEditSchedule((current) => current.filter((item) => item.id !== entry.id))}><Text style={styles.removeText}>Remove lesson</Text></Pressable></View> : <View key={entry.id} style={[styles.period, entry.kind === "break" && styles.breakPeriod]}><Text style={styles.periodTime}>{entry.startTime}–{entry.endTime}</Text><Text style={styles.periodTitle}>{entry.title}</Text><Text style={styles.periodMinutes}>{entry.durationMinutes} min{entry.periodType === "double" ? " · Double period" : ""}</Text></View>) : <Text style={styles.copy}>No school</Text>}{editing && selectedPlan.days.find((day) => day.day === code)?.enabled ? <Pressable style={styles.addLesson} onPress={() => addEditedLesson(code)}><Text style={styles.secondaryText}>Add lesson</Text></Pressable> : null}</View>;
        })}
      </ScrollView>
      {editing ? <><Pressable disabled={busy} style={[styles.primary, busy && styles.disabled]} onPress={() => void saveEditedTimetable()}><Text style={styles.primaryText}>{busy ? "Saving…" : "Save timetable changes"}</Text></Pressable>{error ? <Text style={styles.error}>{error}</Text> : null}</> : null}
    </View> : null}
  </View>;
}

const styles = StyleSheet.create({
  section: { marginTop: 22, borderTopWidth: 1, borderTopColor: "#DCE7EC", paddingTop: 18 },
  heading: { color: palette.navy, fontWeight: "900", fontSize: 19, marginBottom: 7 },
  subheading: { color: palette.navy, fontWeight: "900", fontSize: 17, marginTop: 18, marginBottom: 6 },
  copy: { color: "#587180", lineHeight: 21, marginBottom: 8 }, copyInline: { color: "#587180", lineHeight: 20 },
  row: { flexDirection: "row", flexWrap: "wrap", gap: 8 }, flex: { flex: 1, minWidth: 170 },
  input: { borderWidth: 1, borderColor: "#D5E0E8", borderRadius: 12, padding: 11, marginVertical: 5, color: palette.navy, backgroundColor: "white" },
  periodDuration: { width: 185 },
  dayCard: { borderWidth: 1, borderColor: "#DCE7EC", borderRadius: 15, padding: 12, marginTop: 8, backgroundColor: "#F8FBFC" },
  between: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 10, flexWrap: "wrap" },
  dayTitle: { color: palette.navy, fontWeight: "900", fontSize: 16 }, smallLabel: { color: palette.navy, fontWeight: "800", fontSize: 12 },
  switchLine: { flexDirection: "row", alignItems: "center", gap: 8 }, breakCount: { width: 145 },
  breakRow: { flexDirection: "row", flexWrap: "wrap", gap: 7, alignItems: "center" }, breakName: { flex: 1, minWidth: 160 }, timeInput: { width: 130 },
  subjectRow: { flexDirection: "row", flexWrap: "wrap", gap: 7, alignItems: "center", borderBottomWidth: 1, borderBottomColor: "#E5EDF1", paddingVertical: 5 },
  subjectName: { flex: 1, minWidth: 180 }, subjectNumber: { width: 170 }, remove: { padding: 10 }, removeText: { color: "#B42318", fontWeight: "800" },
  allocation: { width: "100%", color: "#587180", fontSize: 12, fontWeight: "700" },
  primary: { backgroundColor: palette.navy, borderRadius: 13, padding: 14, alignItems: "center", marginTop: 10 }, primaryText: { color: "white", fontWeight: "900" },
  secondary: { borderWidth: 1, borderColor: palette.navy, borderRadius: 12, padding: 11, alignItems: "center", marginTop: 8 }, secondarySmall: { borderWidth: 1, borderColor: palette.navy, borderRadius: 10, padding: 9 }, secondaryText: { color: palette.navy, fontWeight: "900" },
  disabled: { opacity: 0.5 }, error: { color: "#B42318", fontWeight: "800", marginTop: 8 }, capacity: { color: palette.navy, fontWeight: "800", marginTop: 10 },
  savedChoice: { backgroundColor: "#EDF3F6", borderRadius: 11, padding: 12, marginTop: 6 }, savedChoiceActive: { backgroundColor: palette.navy }, savedChoiceText: { color: palette.navy, fontWeight: "800" }, savedChoiceTextActive: { color: "white", fontWeight: "900" },
  preview: { marginTop: 12, borderWidth: 1, borderColor: "#DCE7EC", borderRadius: 15, padding: 12 }, weekGrid: { gap: 8, paddingVertical: 10 }, dayColumn: { width: 190, backgroundColor: "#F6FAFB", borderRadius: 12, padding: 9 }, columnTitle: { color: palette.navy, fontWeight: "900", marginBottom: 7 },
  period: { backgroundColor: "white", borderLeftWidth: 4, borderLeftColor: palette.navy, borderRadius: 9, padding: 8, marginBottom: 6 }, breakPeriod: { backgroundColor: "#FFF5DF", borderLeftColor: "#D18A00" }, periodTime: { color: "#587180", fontSize: 11, fontWeight: "800" }, periodTitle: { color: palette.navy, fontWeight: "900", marginTop: 2 }, periodMinutes: { color: "#667E8B", fontSize: 11, marginTop: 2 },
  actionRow: { flexDirection: "row", flexWrap: "wrap", gap: 7 }, editHelp: { color: "#315E73", backgroundColor: "#EEF7FA", borderRadius: 10, padding: 10, lineHeight: 19, marginTop: 10 }, editPeriod: { backgroundColor: "white", borderWidth: 1, borderColor: "#B8D1DC", borderRadius: 9, padding: 7, marginBottom: 7 }, editInput: { borderWidth: 1, borderColor: "#D5E0E8", borderRadius: 8, padding: 7, color: palette.navy, backgroundColor: "white" }, editTimeRow: { flexDirection: "row", gap: 5, marginTop: 5 }, editTime: { flex: 1 }, removeLesson: { paddingVertical: 7, alignItems: "center" }, addLesson: { borderWidth: 1, borderColor: palette.navy, borderRadius: 9, padding: 8, alignItems: "center", marginTop: 5 },
});
