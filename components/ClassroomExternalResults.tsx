import { useEffect, useMemo, useState } from "react";
import { Alert, Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { PrimaryButton } from "./PrimaryButton";
import { rt } from "../lib/recent-i18n";
import { palette } from "../lib/theme";
import { createClassroomExternalResults } from "../services/ai";
import type { ClassroomActivityType, ClassroomMemberSummary, ClassroomSummary, UserProfile } from "../types/app";

interface Props {
  profile: UserProfile;
  classroom: ClassroomSummary;
  members: ClassroomMemberSummary[];
  onSaved: () => void | Promise<void>;
}

function localDateValue(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function parseResultDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return Number.NaN;
  const date = new Date(`${value}T12:00:00`);
  return Number.isFinite(date.getTime()) && localDateValue(date) === value ? date.getTime() : Number.NaN;
}

export function ClassroomExternalResults({ profile, classroom, members, onSaved }: Props) {
  const [expanded, setExpanded] = useState(false);
  const [type, setType] = useState<ClassroomActivityType>("test");
  const [title, setTitle] = useState("");
  const [subject, setSubject] = useState("");
  const [resultDate, setResultDate] = useState(localDateValue());
  const [totalPoints, setTotalPoints] = useState("100");
  const [note, setNote] = useState("");
  const [marks, setMarks] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const students = useMemo(
    () => members.filter((member) => member.status === "active" && member.role === "student"),
    [members]
  );
  const language = profile.language;

  useEffect(() => {
    setSubject(classroom.subjectName ?? "");
  }, [classroom.classId, classroom.subjectName]);

  const save = async () => {
    const maximum = Number(totalPoints);
    const timestamp = parseResultDate(resultDate.trim());
    if (!title.trim()) return Alert.alert("Activity title required", "Enter the title that should appear as a column on the school result table.");
    if (!subject.trim()) return Alert.alert("Subject required", "Enter the subject for these results.");
    if (!Number.isFinite(timestamp)) return Alert.alert("Check result date", "Use a valid date in YYYY-MM-DD format.");
    if (!Number.isFinite(maximum) || maximum <= 0) return Alert.alert("Check maximum mark", "Enter a maximum obtainable mark greater than zero.");

    const entries = students
      .filter((student) => (marks[student.membershipId] ?? "").trim() !== "")
      .map((student) => ({ membershipId: student.membershipId, pointsAwarded: Number(marks[student.membershipId]) }));
    if (!entries.length) return Alert.alert("Student marks required", "Enter a mark for at least one student.");
    const invalid = entries.find((entry) => !Number.isFinite(entry.pointsAwarded) || entry.pointsAwarded < 0 || entry.pointsAwarded > maximum);
    if (invalid) return Alert.alert("Check student marks", `Every entered mark must be from 0 to ${maximum}.`);

    setSaving(true);
    try {
      const response = await createClassroomExternalResults({
        teacherProfile: profile,
        classId: classroom.classId,
        type,
        title: title.trim(),
        subject: subject.trim(),
        resultDate: timestamp,
        totalPoints: maximum,
        note: note.trim() || undefined,
        entries,
      });
      setTitle("");
      setSubject(classroom.subjectName ?? "");
      setNote("");
      setMarks({});
      setResultDate(localDateValue());
      await onSaved();
      setExpanded(false);
      Alert.alert(
        "Results saved in Classroom",
        `${response.createdCount} result${response.createdCount === 1 ? " was" : "s were"} saved. Open “${response.activity.title}” under Published Activities to review the results, then submit them to the school portal.`
      );
    } catch (error) {
      Alert.alert("Results not saved", error instanceof Error ? error.message : "Please check the entries and try again.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <View style={styles.card}>
      <Pressable accessibilityRole="button" style={styles.header} onPress={() => setExpanded((current) => !current)}>
        <View style={styles.headerCopy}>
          <Text style={styles.title}>{rt(language, "enterExternalResults")}</Text>
          <Text style={styles.hint}>{rt(language, "externalResultsHint")}</Text>
        </View>
        <Text style={styles.toggle}>{expanded ? "−" : "+"}</Text>
      </Pressable>
      {expanded ? (
        <View style={styles.form}>
          {!classroom.schoolId ? <Text style={styles.warning}>{rt(language, "resultEntrySchoolLinkRequired")}</Text> : null}
          {!students.length ? <Text style={styles.warning}>{rt(language, "noActiveStudents")}</Text> : null}

          <Text style={styles.label}>{rt(language, "assessmentTitle")}</Text>
          <TextInput value={title} onChangeText={setTitle} placeholder={rt(language, "assessmentTitlePlaceholder")} placeholderTextColor="#8092A7" style={styles.input}/>
          <Text style={styles.label}>{rt(language, "subject")}</Text>
          <TextInput value={subject} onChangeText={setSubject} placeholder={rt(language, "subject")} placeholderTextColor="#8092A7" style={styles.input}/>

          <Text style={styles.label}>Result type</Text>
          <View style={styles.typeRow}>
            {(["assignment", "test", "exam"] as ClassroomActivityType[]).map((entry) => (
              <PrimaryButton key={entry} compact label={entry === "assignment" ? "Assignment" : entry === "test" ? "Test" : "Exam"} variant={type === entry ? "primary" : "secondary"} onPress={() => setType(entry)} style={styles.typeButton}/>
            ))}
          </View>

          <View style={styles.fieldRow}>
            <View style={styles.field}>
              <Text style={styles.label}>{rt(language, "resultDate")}</Text>
              <TextInput value={resultDate} onChangeText={setResultDate} placeholder="YYYY-MM-DD" autoCapitalize="none" style={styles.input}/>
            </View>
            <View style={styles.field}>
              <Text style={styles.label}>{rt(language, "maxMark")}</Text>
              <TextInput value={totalPoints} onChangeText={setTotalPoints} keyboardType="decimal-pad" placeholder="100" style={styles.input}/>
            </View>
          </View>

          <Text style={styles.label}>{rt(language, "sourceNote")}</Text>
          <TextInput value={note} onChangeText={setNote} placeholder={rt(language, "sourceNotePlaceholder")} placeholderTextColor="#8092A7" style={styles.input}/>

          <Text style={styles.sectionTitle}>{rt(language, "enterStudentMarks")}</Text>
          <Text style={styles.hint}>{rt(language, "blankMarkHint")}</Text>
          {students.map((student) => (
            <View key={student.membershipId} style={styles.studentRow}>
              <View style={styles.studentCopy}>
                <Text style={styles.studentName}>{student.name}</Text>
                <Text style={styles.studentId}>{student.quiksId}</Text>
              </View>
              <TextInput
                accessibilityLabel={`Mark for ${student.name}`}
                value={marks[student.membershipId] ?? ""}
                onChangeText={(value) => setMarks((current) => ({ ...current, [student.membershipId]: value }))}
                keyboardType="decimal-pad"
                placeholder={`0–${totalPoints || "100"}`}
                style={styles.markInput}
              />
            </View>
          ))}
          <PrimaryButton label={rt(language, "saveClassResults")} onPress={() => void save()} loading={saving} disabled={!classroom.schoolId || !students.length}/>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: "#FFFFFF", borderRadius: 24, padding: 20, gap: 14 },
  header: { flexDirection: "row", alignItems: "flex-start", gap: 12 },
  headerCopy: { flex: 1, gap: 5 },
  title: { color: palette.navy, fontSize: 21, fontWeight: "800" },
  hint: { color: "#526B78", fontSize: 14, lineHeight: 20 },
  toggle: { color: palette.navy, fontSize: 28, fontWeight: "800", lineHeight: 30 },
  form: { gap: 12 },
  warning: { color: "#B42318", backgroundColor: "#FFF1F0", borderRadius: 12, padding: 12, fontWeight: "700" },
  label: { color: palette.navy, fontSize: 14, fontWeight: "800" },
  sectionTitle: { color: palette.navy, fontSize: 18, fontWeight: "800", marginTop: 6 },
  input: { minHeight: 50, borderWidth: 1, borderColor: "#D6E0E8", borderRadius: 14, paddingHorizontal: 14, color: palette.navy, backgroundColor: "#F8FAFC" },
  typeRow: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  typeButton: { flexGrow: 1, minWidth: 96 },
  fieldRow: { flexDirection: "row", flexWrap: "wrap", gap: 12 },
  field: { flex: 1, minWidth: 190, gap: 8 },
  studentRow: { flexDirection: "row", alignItems: "center", gap: 12, borderTopWidth: 1, borderTopColor: "#E6EDF2", paddingTop: 12 },
  studentCopy: { flex: 1 },
  studentName: { color: palette.navy, fontSize: 15, fontWeight: "800" },
  studentId: { color: "#607785", fontSize: 12, marginTop: 2 },
  markInput: { width: 112, minHeight: 46, borderWidth: 1, borderColor: "#D6E0E8", borderRadius: 13, paddingHorizontal: 12, color: palette.navy, backgroundColor: "#F8FAFC", textAlign: "center" },
});
