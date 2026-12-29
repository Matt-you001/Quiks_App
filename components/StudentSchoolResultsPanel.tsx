import { useEffect, useState } from "react";
import { ActivityIndicator, StyleSheet, Text, View } from "react-native";
import { PrimaryButton } from "./PrimaryButton";
import { palette } from "../lib/theme";
import { ordinal } from "../lib/school-report-print";
import { printSchoolReport } from "../lib/print-school-report";
import { getStudentSchoolReport, getStudentSchoolResults } from "../services/ai";
import type { StudentSchoolReport, StudentSchoolResultRow, StudentSchoolResults } from "../types/school-results";

const percent = (value: number) => `${value}%`;
const date = (value: number) => new Date(value).toLocaleDateString();

function ResultRow({ row }: { row: StudentSchoolResultRow }) {
  const details = [row.className, row.type, row.submittedAt ? date(row.submittedAt) : undefined].filter(Boolean).join(" · ");
  return <View style={styles.row}>
    <Text style={styles.title}>{row.subject} · {row.title}</Text>
    <Text style={styles.copy}>{percent(row.score)}{row.pointsAwarded != null && row.totalPoints != null ? ` · ${row.pointsAwarded} / ${row.totalPoints} marks` : ""}</Text>
    {details ? <Text style={styles.copy}>{details}</Text> : null}
  </View>;
}

export function StudentSchoolResultsPanel({ schoolId }: { schoolId: string }) {
  const [data, setData] = useState<StudentSchoolResults>();
  const [report, setReport] = useState<StudentSchoolReport>();
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState("");
  async function load(page: number) {
    setBusy(true); setError(""); setReport(undefined);
    try { setData(await getStudentSchoolResults(schoolId, page)); }
    catch (caught) { setData(undefined); setError(caught instanceof Error ? caught.message : "Unable to load your results."); }
    finally { setBusy(false); }
  }
  useEffect(() => { void load(1); }, [schoolId]);
  async function openReport(reportId: string) {
    setBusy(true); setError("");
    try { setReport((await getStudentSchoolReport(schoolId, reportId)).report); }
    catch (caught) { setError(caught instanceof Error ? caught.message : "Unable to open the report."); }
    finally { setBusy(false); }
  }
  return <View style={styles.panel}>
    {busy ? <ActivityIndicator accessibilityLabel="Loading school results" color={palette.navy}/> : null}
    {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
    {report ? <>
      <PrimaryButton label="Back to my results" variant="secondary" onPress={() => setReport(undefined)} compact/>
      <Text style={styles.heading}>{report.heading}</Text><Text style={styles.title}>{report.title} · {report.studentName}</Text>
      <PrimaryButton label="Print / Save report" onPress={() => {
        setError("");
        void printSchoolReport(report.printSheet).catch((caught) => setError(caught instanceof Error ? caught.message : "Unable to print your report."));
      }} compact/>
      {report.className ? <Text style={styles.copy}>Class: {report.className}</Text> : null}
      {report.admissionNumber ? <Text style={styles.copy}>Admission number: {report.admissionNumber}</Text> : null}
      {report.average != null ? <Text style={styles.title}>Overall average: {percent(report.average)}</Text> : null}
      {report.classPosition && report.classSize ? <Text style={styles.title}>Class position: {ordinal(report.classPosition)} of {report.classSize}</Text> : null}
      {report.fields.map((field, index) => <Text key={index} style={styles.copy}>{field.label}: {field.value || "—"}</Text>)}
      {report.rows.map((row) => <ResultRow key={row.resultId} row={row}/>)}
      {report.sections.map((section, index) => <View key={index} style={styles.row}><Text style={styles.title}>{section.title}</Text>{section.items.map((item, itemIndex) => <Text key={itemIndex} style={styles.copy}>{item.label}: {item.value || "—"}</Text>)}</View>)}
      {report.comment ? <View style={styles.row}><Text style={styles.title}>Teacher’s comment</Text><Text style={styles.copy}>{report.comment}</Text></View> : null}
      {report.teacherName ? <Text style={styles.copy}>Class teacher: {report.teacherName}</Text> : null}
      {report.principalName ? <Text style={styles.copy}>Principal / Head Teacher: {report.principalName}</Text> : null}
      {report.calculation ? <Text style={styles.copy}>{report.calculation}</Text> : null}
      {report.footerNote ? <Text style={styles.copy}>{report.footerNote}</Text> : null}
    </> : <>
      <Text style={styles.heading}>My school results</Text>
      <PrimaryButton label="Refresh results" variant="secondary" disabled={busy} onPress={() => void load(data?.page ?? 1)} compact/>
      {data ? <>
        {data.reports.length ? <Text style={styles.title}>Published report sheets</Text> : null}
        {data.reports.map((entry) => <PrimaryButton key={entry.reportId} label={`${entry.title} · ${date(entry.publishedAt)}`} variant="secondary" disabled={busy} onPress={() => void openReport(entry.reportId)}/>)}
        {data.visibility === "when_released" && !data.total ? <Text style={styles.copy}>{data.reports.length ? "Open a released report sheet to see and print its results." : "Your school hasn’t released any results for you yet."}</Text> : data.average != null ? <>
          <Text style={styles.title}>Overall activity average: {percent(data.average)}</Text>
          <Text style={styles.copy}>{data.visibility === "when_released" ? "Based on the latest result released for each activity." : "Based on the latest finalized result submitted to the portal for each activity."} This is not a term grade.</Text>
          {data.subjects.map((item) => <Text key={item.subject} style={styles.copy}>{item.subject}: {percent(item.average)} · {item.count} {item.count === 1 ? "activity" : "activities"}</Text>)}
        </> : <Text style={styles.copy}>No finalized activity marks have been submitted to your school portal yet.</Text>}
        {data.rows.map((row) => <ResultRow key={row.resultId} row={row}/>)}
        {data.total > 50 ? <View style={styles.actions}>
          <PrimaryButton label="Previous" variant="secondary" disabled={busy || data.page <= 1} onPress={() => void load(data.page - 1)} compact/>
          <Text style={styles.copy}>Page {data.page} of {Math.ceil(data.total / 50)}</Text>
          <PrimaryButton label="Next" variant="secondary" disabled={busy || data.page * 50 >= data.total} onPress={() => void load(data.page + 1)} compact/>
        </View> : null}
      </> : null}
    </>}
  </View>;
}

const styles = StyleSheet.create({
  panel: { backgroundColor: "#F4F8FA", borderRadius: 16, padding: 14, gap: 10 },
  heading: { color: palette.navy, fontSize: 19, fontWeight: "900" },
  title: { color: palette.navy, fontWeight: "800" },
  copy: { color: "#486474", lineHeight: 20 },
  row: { borderTopWidth: 1, borderColor: "#DCE7EC", paddingTop: 8, gap: 4 },
  actions: { flexDirection: "row", alignItems: "center", flexWrap: "wrap", gap: 8 },
  error: { color: "#B42318" },
});
