import { useState } from "react";
import { Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { palette } from "../lib/theme";
import { schoolGradeProgression } from "../services/ai";
import type { SchoolClassNamingMode, SchoolGradeProgressionState } from "../types/app";

function Button({ label, onPress, disabled }: { label: string; onPress: () => void; disabled?: boolean }) {
  return <Pressable accessibilityRole="button" disabled={disabled} onPress={onPress} style={[s.button, disabled && { opacity: .5 }]}><Text style={s.white}>{label}</Text></Pressable>;
}
function Select({ label, value, options, onChange }: { label: string; value: string; options: { id: string; name: string }[]; onChange: (id: string) => void }) {
  const [open, setOpen] = useState(false);
  return <View><Text style={s.label}>{label}</Text><Pressable accessibilityRole="button" style={s.input} onPress={() => setOpen(true)}><Text>{options.find(o => o.id === value)?.name ?? "Select…"} ▾</Text></Pressable><Modal visible={open} transparent onRequestClose={() => setOpen(false)}><View style={s.overlay}><View style={s.card}><Text style={s.heading}>{label}</Text><ScrollView style={{ maxHeight: 360 }}>{options.map(o => <Pressable key={o.id} style={s.input} onPress={() => { onChange(o.id); setOpen(false); }}><Text>{o.name}</Text></Pressable>)}</ScrollView><Button label="Close" onPress={() => setOpen(false)}/></View></View></Modal></View>;
}
const namingChoices = [
  { id: "grade", name: "Grade 1–12" }, { id: "primary_secondary", name: "Nursery, Primary, JSS and SS" },
  { id: "year", name: "Year 1–13" }, { id: "class", name: "Class 1–12" }, { id: "custom", name: "My school's custom names" },
];

const localDateKey = (timestamp: number) => {
  const date = new Date(timestamp);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
};
export function SchoolClassProgressionPanel({ schoolId, onSchoolUpdated }: { schoolId: string; onSchoolUpdated?: () => void }) {
  const [data, setData] = useState<SchoolGradeProgressionState>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [studentId, setStudentId] = useState("");
  const [destination, setDestination] = useState("");
  const [selected, setSelected] = useState<string[]>([]);
  const [session, setSession] = useState("");
  const [date, setDate] = useState("");
  const students = data?.students ?? [];
  const levels = data?.classNaming.names ?? [];
  const [namingMode, setNamingMode] = useState<SchoolClassNamingMode>("grade");
  const [customNames, setCustomNames] = useState("");
  const student = students.find((m) => m.membershipId === studentId);
  const current = String(student?.grade ?? "").trim();
  const plan = data?.plan;
  const candidates = data?.candidates ?? [];
  const chosen = candidates.filter((m) => selected.includes(m.membershipId));
  const time = /^\d{4}-\d{2}-\d{2}$/.test(date) ? new Date(`${date}T23:59:59`) : null;
  const runAt = time && Number.isFinite(time.getTime()) && localDateKey(time.getTime()) === date ? time.getTime() : 0;
  async function run(request: Parameters<typeof schoolGradeProgression>[1], success = "") {
    if (busy) return;
    setBusy(true); setError(""); setMessage("");
    try {
      const updated = await schoolGradeProgression(schoolId, request);
      setData(updated);
      setNamingMode(updated.classNaming.mode === "unconfigured" ? "grade" : updated.classNaming.mode);
      setCustomNames(updated.classNaming.mode === "custom" ? updated.classNaming.names.join(", ") : "");
      setSelected([]);
      if (request.action === "move") setDestination("");
      if (request.action !== "get") onSchoolUpdated?.();
      setMessage(success);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Class progression could not be updated.");
    } finally { setBusy(false); }
  }
  return <View style={s.card}>
    <Text style={s.heading}>Class progression</Text>
    <Text>Update class levels for students in the Registry or on the school membership list. These are separate records. Subject classroom enrolments and past results stay unchanged.</Text>
    <Button label={data ? "Refresh progression status" : "Open class progression"} disabled={busy} onPress={() => void run({ action: "get" })}/>
    {error ? <Text accessibilityRole="alert" style={s.error}>{error}</Text> : null}
    {message ? <Text accessibilityLiveRegion="polite">{message}</Text> : null}
    {data && <>
      <Text style={s.label}>Class levels (in promotion order)</Text>
      <Select label="Naming system" value={namingMode} options={namingChoices} onChange={(value) => setNamingMode(value as SchoolClassNamingMode)}/>
      {namingMode === "custom" ? <TextInput accessibilityLabel="Ordered class levels" placeholder="e.g. Form 1, Form 2, Form 3" value={customNames} onChangeText={setCustomNames} style={s.input}/> : null}
      <Button label="Save class levels" disabled={busy || (namingMode === "custom" && !customNames.trim())} onPress={() => void run({ action: "naming", classNaming: { mode: namingMode, label: data.classNaming.mode === "custom" ? data.classNaming.label : "Class level", names: customNames.split(/[,\n]/).map((name) => name.trim()).filter(Boolean) } }, "Class levels saved.")}/>
      {!levels.length ? <Text>Save your school’s ordered class levels before promoting students.</Text> : <>
        <Text style={s.label}>Move a student now</Text>
        <Select label="Student" value={studentId} options={students.map((m) => ({ id: m.membershipId, name: `${m.displayName} · ${m.source === "registry" ? "Registry" : "School member"} · ${m.grade || "No class level"}` }))} onChange={(id) => {
          setStudentId(id);
          setDestination(candidates.find((m) => m.membershipId === id)?.to ?? "");
        }}/>
        <Select label="New class level" value={destination} options={levels.filter((level) => level !== current).map((level) => ({ id: level, name: level }))} onChange={setDestination}/>
        <Button label="Save class change" disabled={busy || !student || !destination || destination === current} onPress={() => void run({ action: "move", membershipId: studentId, expectedGrade: current, to: destination }, "Student class level updated.")}/>
      </>}
      <Text style={s.label}>End-of-session promotion</Text>
      {plan && <Text>{plan.session} · {plan.status} · {new Date(plan.runAt).toLocaleString()} · {plan.selectedCount} selected{plan.status === "completed" ? ` · ${plan.promoted} promoted, ${plan.skipped} skipped` : ""}</Text>}
      {plan?.status === "scheduled" ? <>
        <Text>If Operations Foundation is unavailable on the scheduled date, promotion remains pending and will run when access is restored.</Text>
        <Button label="Cancel scheduled promotion" disabled={busy} onPress={() => void run({ action: "cancel", planId: plan.id }, "Scheduled promotion cancelled.")}/>
      </> : levels.length ? <>
        <Text>Only selected students move up one level. Leave students who should repeat unchecked. Final-level students and unrecognised levels are not moved automatically.</Text>
        <TextInput accessibilityLabel="Academic session" placeholder="Session name, e.g. 2026/2027" value={session} onChangeText={setSession} maxLength={80} style={s.input}/>
        <TextInput accessibilityLabel="Last day of session" placeholder="Last day of session: YYYY-MM-DD" value={date} onChangeText={setDate} maxLength={10} style={s.input}/>
        <Text>{runAt ? `Promotion time: ${new Date(runAt).toLocaleString()} (your device’s time zone).` : "Promotion runs at the end of the chosen day in your device’s time zone."}</Text>
        <View style={s.row}>
          <Button label="Select all eligible" disabled={busy || !candidates.length} onPress={() => setSelected(candidates.map((m) => m.membershipId))}/>
          <Button label="Clear selection" disabled={busy || !selected.length} onPress={() => setSelected([])}/>
        </View>
        {!candidates.length ? <Text>No active students currently have a matching class with a next level.</Text> : <ScrollView nestedScrollEnabled style={{ maxHeight: 300 }}>
          {candidates.map((m) => {
            const checked = selected.includes(m.membershipId);
            return <Pressable key={m.membershipId} accessibilityRole="checkbox" accessibilityState={{ checked }} disabled={busy} style={[s.input, checked && s.active]} onPress={() => setSelected((previous) => checked ? previous.filter((id) => id !== m.membershipId) : [...previous, m.membershipId])}>
              <Text>{checked ? "✓ " : ""}{m.displayName} · {m.membershipId.startsWith("registry:") ? "Registry" : "School member"} · {m.from} → {m.to}</Text>
            </Pressable>;
          })}
        </ScrollView>}
        <Button label={`Schedule promotion (${chosen.length})`} disabled={busy || !session.trim() || runAt <= Date.now() || !chosen.length} onPress={() => void run({ action: "schedule", session, runAt, students: chosen }, "End-of-session promotion scheduled.")}/>
      </> : null}
    </>}
  </View>;
}

const s = StyleSheet.create({
  card: { backgroundColor: "white", borderRadius: 20, padding: 20, gap: 12 },
  heading: { fontSize: 22, fontWeight: "800", color: palette.navy },
  label: { fontWeight: "700", color: palette.navy },
  input: { padding: 14, borderWidth: 1, borderColor: "#CBD5E1", borderRadius: 12, backgroundColor: "#F8FAFC", marginTop: 6 },
  button: { padding: 13, borderRadius: 12, backgroundColor: palette.navy, alignItems: "center" },
  white: { color: "white", fontWeight: "700" },
  overlay: { flex: 1, justifyContent: "center", padding: 24, backgroundColor: "#0008" },
  row: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  active: { backgroundColor: "#CDECE8" },
  error: { color: "#B91C1C" },
});
