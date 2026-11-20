import { MaterialCommunityIcons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import { router, useFocusEffect } from "expo-router";
import { useCallback, useMemo, useState } from "react";
import { Alert, Modal, Platform, Pressable, StyleSheet, Text, TextInput, View, useWindowDimensions } from "react-native";
import { AppBackground } from "../components/AppBackground";
import { PrimaryButton } from "../components/PrimaryButton";
import { appVariant } from "../lib/app-variant";
import { readAppState, upsertProfile } from "../lib/storage";
import { refreshSchoolProfileAccess } from "../lib/school-identity";
import { getCreatedCourseSubjects, getLocalizedSubjects } from "../lib/subjects";
import { palette, shadows } from "../lib/theme";
import { generateCreatedCourseMetadata } from "../services/ai";
import type { UserProfile } from "../types/app";

export default function PracticeScreen() {
  const { width } = useWindowDimensions();
  const isWeb = Platform.OS === "web";
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [checked, setChecked] = useState(false);
  const [showCourseCreator, setShowCourseCreator] = useState(false);
  const [courseName, setCourseName] = useState("");
  const [courseSubtitle, setCourseSubtitle] = useState("");
  const [savingCourse, setSavingCourse] = useState(false);

  useFocusEffect(useCallback(() => {
    void (async () => {
      const state = await readAppState({ awaitCloudRefresh: true });
      if (!state.isAuthenticated) {
        router.replace("/login" as never);
        return;
      }
      let selected = state.profiles.find((entry) => entry.id === state.currentProfileId) ?? state.profiles[0] ?? null;
      if (selected?.schoolMembershipId) selected = await refreshSchoolProfileAccess(selected);
      setProfile(selected);
      setChecked(true);
    })();
  }, []));

  const language = profile?.language ?? "en";
  const subjects = useMemo(() => getLocalizedSubjects(language), [language]);
  const createdCourses = useMemo(() => getCreatedCourseSubjects(profile), [profile]);
  const columns = width >= 1120 ? 4 : width >= 820 ? 3 : width >= 560 ? 2 : 1;
  const gap = 14;
  const canvasWidth = isWeb ? Math.min(Math.max(width - 72, 320), 1200) : Math.max(width - 40, 280);
  const cardWidth = columns === 1 ? canvasWidth : Math.floor((canvasWidth - gap * (columns - 1)) / columns);

  if (!checked) return <AppBackground><Text style={styles.loading}>Loading practice subjects…</Text></AppBackground>;

  const resetCourseCreator = () => {
    setCourseName("");
    setCourseSubtitle("");
    setShowCourseCreator(false);
  };

  const createCourse = async () => {
    if (!profile) return;
    const name = courseName.trim();
    const subtitle = courseSubtitle.trim();
    if (!name) {
      Alert.alert("Course title needed", "Enter the title of the course you want to create.");
      return;
    }
    if ((profile.createdCourses ?? []).some((course) => course.name.trim().toLowerCase() === name.toLowerCase()) || subjects.some((subject) => subject.name.toLowerCase() === name.toLowerCase())) {
      Alert.alert("Course already exists", "Choose a different course title.");
      return;
    }
    setSavingCourse(true);
    try {
      const metadata = await generateCreatedCourseMetadata({ profile, title: name, subtitle: subtitle || undefined });
      const createdAt = Date.now();
      const updated: UserProfile = {
        ...profile,
        updatedAt: createdAt,
        createdCourses: [...(profile.createdCourses ?? []), {
          id: `created-course-${createdAt.toString(36)}-${Math.random().toString(36).slice(2, 8)}`,
          name: name.slice(0, 100),
          subtitle: metadata.subtitle.slice(0, 160),
          description: metadata.description.slice(0, 500),
          topics: metadata.topics.slice(0, 30),
          icon: metadata.icon,
          createdAt,
        }],
      };
      await upsertProfile(updated);
      setProfile(updated);
      resetCourseCreator();
    } catch (error) {
      Alert.alert("Course not created", error instanceof Error ? error.message : "Please try again.");
    } finally {
      setSavingCourse(false);
    }
  };

  const deleteCourse = (courseId: string, name: string) => {
    if (!profile) return;
    const remove = async () => {
      const updated = { ...profile, updatedAt: Date.now(), createdCourses: (profile.createdCourses ?? []).filter((course) => course.id !== courseId) };
      await upsertProfile(updated);
      setProfile(updated);
    };
    if (Platform.OS === "web") {
      if (globalThis.confirm(`Delete “${name}”?\n\nExisting results will remain in your history.`)) void remove();
      return;
    }
    Alert.alert("Delete course?", `Delete “${name}”? Existing results will remain in your history.`, [
      { text: "Cancel", style: "cancel" },
      { text: "Delete", style: "destructive", onPress: () => void remove() },
    ]);
  };

  return (
    <AppBackground webContentWidth="wide">
      <View style={styles.hero}>
        <Text style={styles.eyebrow}>PRACTICE / QUIZ</Text>
        <Text style={styles.title}>Choose a {appVariant.curriculumSingular.toLowerCase()}</Text>
        <Text style={styles.subtitle}>{profile ? `Practising as ${profile.name}` : "Create or select a learner profile to begin."}</Text>
        {appVariant.id === "uni" && profile ? <Pressable style={styles.createCourseButton} onPress={() => setShowCourseCreator(true)}><MaterialCommunityIcons name="plus-circle-outline" size={22} color={palette.navy}/><Text style={styles.createCourseButtonText}>Create a Course</Text></Pressable> : null}
      </View>
      {appVariant.id === "uni" ? <Text style={styles.sectionTitle}>Pre-saved Courses</Text> : null}
      <View style={styles.grid}>
        {subjects.map((subject) => (
          <Pressable
            key={subject.id}
            onPress={() => profile
              ? router.push({ pathname: "/subject/[slug]", params: { slug: subject.id } })
              : router.push({ pathname: "/profile-editor", params: { mode: "create" } } as never)}
            style={[styles.pressable, { width: cardWidth }]}
          >
            <LinearGradient colors={subject.accent} style={styles.card}>
              <MaterialCommunityIcons name={subject.icon as never} size={29} color={palette.white} />
              <Text style={styles.subject}>{subject.name}</Text>
              <Text style={styles.tagline}>{subject.tagline}</Text>
            </LinearGradient>
          </Pressable>
        ))}
      </View>
      {appVariant.id === "uni" ? <>
        <Text style={[styles.sectionTitle, styles.createdHeading]}>Created Courses</Text>
        {createdCourses.length ? <View style={styles.grid}>{createdCourses.map((course) => (
          <View key={course.id} style={[styles.createdCourseWrap, { width: cardWidth }]}>
            <Pressable onPress={() => router.push({ pathname: "/subject/[slug]", params: { slug: course.id } })} style={styles.createdCoursePressable}>
              <LinearGradient colors={course.accent} style={styles.card}>
                <MaterialCommunityIcons name={course.icon as never} size={29} color={palette.white}/>
                <Text style={styles.subject}>{course.name}</Text>
                <Text style={styles.tagline}>{course.tagline}</Text>
              </LinearGradient>
            </Pressable>
            <Pressable accessibilityRole="button" accessibilityLabel={`Delete ${course.name}`} onPress={() => deleteCourse(course.id, course.name)} style={styles.deleteCourseButton}><MaterialCommunityIcons name="delete-outline" size={20} color="#B42318"/><Text style={styles.deleteCourseText}>Delete</Text></Pressable>
          </View>
        ))}</View> : <View style={styles.emptyCreatedCourses}><Text style={styles.emptyCreatedTitle}>No created courses yet</Text><Text style={styles.emptyCreatedText}>Create a personal course for any programme, discipline, or specialist subject not already listed.</Text></View>}
      </> : null}
      <Modal visible={showCourseCreator} transparent animationType="fade" onRequestClose={resetCourseCreator}>
        <Pressable style={styles.modalBackdrop} onPress={resetCourseCreator}>
          <Pressable style={styles.modalCard} onPress={(event) => event.stopPropagation()}>
            <Text style={styles.modalTitle}>Create a Course</Text>
            <Text style={styles.modalHint}>This course will be saved only to {profile?.name ?? "the selected profile"}.</Text>
            <Text style={styles.inputLabel}>Course title</Text>
            <TextInput value={courseName} onChangeText={setCourseName} placeholder="e.g. Petroleum Engineering" maxLength={100} style={styles.input}/>
            <Text style={styles.inputLabel}>Subtitle / major branches (optional)</Text>
            <TextInput value={courseSubtitle} onChangeText={setCourseSubtitle} placeholder="e.g. Drilling, reservoirs, production, and energy systems" maxLength={160} multiline style={[styles.input, styles.textArea]}/>
            <Text style={styles.modalHint}>If you leave the subtitle empty, AI will derive the major branches from the course title. AI will also prepare its topic list, description, and course icon.</Text>
            <View style={styles.modalActions}><PrimaryButton label="Create Course" onPress={() => void createCourse()} loading={savingCourse} style={styles.modalAction}/><PrimaryButton label="Cancel" variant="ghost" onPress={resetCourseCreator} style={styles.modalAction}/></View>
          </Pressable>
        </Pressable>
      </Modal>
    </AppBackground>
  );
}

const styles = StyleSheet.create({
  loading: { marginTop: 40, textAlign: "center", color: palette.navy, fontWeight: "800" },
  hero: { backgroundColor: palette.navy, borderRadius: 26, padding: 24, marginBottom: 18, ...shadows.card },
  eyebrow: { color: "#70E2D8", fontWeight: "900", letterSpacing: 1.4 },
  title: { color: palette.white, fontSize: 30, fontWeight: "900", marginTop: 7 },
  subtitle: { color: "#D8E8EE", fontSize: 16, marginTop: 7 },
  createCourseButton: { marginTop: 18, alignSelf: "flex-start", flexDirection: "row", alignItems: "center", gap: 8, backgroundColor: palette.white, borderRadius: 16, paddingHorizontal: 16, paddingVertical: 12 },
  createCourseButtonText: { color: palette.navy, fontWeight: "900", fontSize: 16 },
  sectionTitle: { width: "100%", maxWidth: 1200, alignSelf: "center", color: palette.navy, fontSize: 23, fontWeight: "900", marginBottom: 12 },
  createdHeading: { marginTop: 28 },
  grid: { width: "100%", maxWidth: 1200, alignSelf: "center", flexDirection: "row", flexWrap: "wrap", gap: 14 },
  pressable: { minWidth: 0 },
  card: { minHeight: 185, borderRadius: 24, padding: 22, justifyContent: "space-between", ...shadows.card },
  subject: { color: palette.white, fontSize: 23, fontWeight: "900", marginTop: 18 },
  tagline: { color: "rgba(255,255,255,0.9)", fontSize: 15, lineHeight: 21, marginTop: 8 },
  createdCourseWrap: { minWidth: 0, backgroundColor: palette.white, borderRadius: 24, overflow: "hidden", ...shadows.card },
  createdCoursePressable: { width: "100%" },
  deleteCourseButton: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, paddingVertical: 12, backgroundColor: "#FFF5F3" },
  deleteCourseText: { color: "#B42318", fontWeight: "800" },
  emptyCreatedCourses: { width: "100%", maxWidth: 1200, alignSelf: "center", borderRadius: 22, padding: 20, backgroundColor: palette.white, ...shadows.card },
  emptyCreatedTitle: { color: palette.navy, fontWeight: "900", fontSize: 18 },
  emptyCreatedText: { color: palette.slate, marginTop: 7, lineHeight: 21 },
  modalBackdrop: { flex: 1, justifyContent: "center", padding: 20, backgroundColor: "rgba(2,24,43,0.72)" },
  modalCard: { width: "100%", maxWidth: 620, alignSelf: "center", borderRadius: 26, backgroundColor: palette.white, padding: 22, gap: 10, ...shadows.card },
  modalTitle: { color: palette.navy, fontSize: 26, fontWeight: "900" },
  modalHint: { color: palette.slate, lineHeight: 20 },
  inputLabel: { color: palette.navy, fontWeight: "800", marginTop: 5 },
  input: { borderWidth: 1, borderColor: "#CAD8E2", borderRadius: 14, backgroundColor: "#F8FAFC", paddingHorizontal: 14, paddingVertical: 12, color: palette.ink },
  textArea: { minHeight: 86, textAlignVertical: "top" },
  modalActions: { flexDirection: "row", flexWrap: "wrap", gap: 10, marginTop: 8 },
  modalAction: { flexGrow: 1, minWidth: 160 },
});
