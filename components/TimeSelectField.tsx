import { useState } from "react";
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { palette, shadows } from "../lib/theme";

const TIMES = Array.from({ length: 96 }, (_, index) => `${String(Math.floor(index / 4)).padStart(2, "0")}:${String((index % 4) * 15).padStart(2, "0")}`);

export function TimeSelectField({ label, value, onChange }: { label: string; value: string; onChange: (value: string) => void }) {
  const [visible, setVisible] = useState(false);
  return <View style={styles.wrap}>
    <Text style={styles.label}>{label}</Text>
    <Pressable style={styles.trigger} onPress={() => setVisible(true)} accessibilityRole="button"><Text style={styles.triggerText}>{value || "Select time"} ▾</Text></Pressable>
    <Modal transparent visible={visible} animationType="fade" onRequestClose={() => setVisible(false)}>
      <Pressable style={styles.backdrop} onPress={() => setVisible(false)}><Pressable style={styles.card} onPress={() => undefined}>
        <Text style={styles.heading}>{label}</Text><ScrollView style={styles.list}>{TIMES.map((time) => <Pressable key={time} style={[styles.option, time === value && styles.selected]} onPress={() => { onChange(time); setVisible(false); }}><Text style={[styles.optionText, time === value && styles.selectedText]}>{time}</Text></Pressable>)}</ScrollView>
        <Pressable style={styles.cancel} onPress={() => setVisible(false)}><Text style={styles.cancelText}>Cancel</Text></Pressable>
      </Pressable></Pressable>
    </Modal>
  </View>;
}

const styles = StyleSheet.create({
  wrap: { flex: 1, minWidth: 135 }, label: { color: palette.navy, fontWeight: "800", fontSize: 12, marginTop: 6, marginBottom: 5 },
  trigger: { minHeight: 48, justifyContent: "center", borderWidth: 1, borderColor: "#D5E0E8", borderRadius: 12, paddingHorizontal: 12, backgroundColor: "white" }, triggerText: { color: palette.navy, fontWeight: "800" },
  backdrop: { flex: 1, backgroundColor: "rgba(8,17,31,0.55)", alignItems: "center", justifyContent: "center", padding: 20 }, card: { width: "100%", maxWidth: 380, maxHeight: "80%", backgroundColor: "white", borderRadius: 20, padding: 16, ...shadows.card },
  heading: { color: palette.navy, fontWeight: "900", fontSize: 19, marginBottom: 8 }, list: { maxHeight: 430 }, option: { padding: 13, borderBottomWidth: 1, borderBottomColor: "#E5EDF1" }, selected: { backgroundColor: palette.navy, borderRadius: 9 }, optionText: { color: palette.navy, textAlign: "center", fontWeight: "700" }, selectedText: { color: "white" }, cancel: { padding: 12, alignItems: "center" }, cancelText: { color: palette.navy, fontWeight: "900" },
});
