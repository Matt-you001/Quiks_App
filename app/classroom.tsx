import { useFocusEffect, router, useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Alert, Image, Linking, Modal, Platform, Pressable, ScrollView, Share, StyleSheet, Switch, Text, TextInput, View } from "react-native";
import { MaterialIcons } from "@expo/vector-icons";
import * as Clipboard from "expo-clipboard";
import * as DocumentPicker from "expo-document-picker";
import * as FileSystem from "expo-file-system/legacy";
import { AppBackground } from "../components/AppBackground";
import { BackIconButton } from "../components/BackIconButton";
import { PrimaryButton } from "../components/PrimaryButton";
import { MathText } from "../components/MathText";
import { PremiumFeatureDialog } from "../components/PremiumFeatureDialog";
import { ClassroomLessonNotes } from "../components/ClassroomLessonNotes";
import { ClassroomChat } from "../components/ClassroomChat";
import { ClassroomExternalResults } from "../components/ClassroomExternalResults";
import { appVariant } from "../lib/app-variant";
import { getAcademicPackageAccess } from "../lib/academic-packages";
import { createClassroomInvitationLink, createClassroomInvitationMessage } from "../lib/classroom-invite";
import { getDifficultyLabel, t } from "../lib/i18n";
import { canUseClassroom } from "../lib/subscription";
import { readAppState } from "../lib/storage";
import { refreshSchoolProfileAccess } from "../lib/school-identity";
import { palette, shadows } from "../lib/theme";
import {
  createClassroomAssignment,
  createClassroomClass,
  manageSchoolTeacherClass,
  deleteClassroomActivity,
  deleteClassroomClass,
  duplicateClassroomActivity,
  generateClassroomQuestionCandidates,
  getClassroomActivityDetails,
  getClassroomDetails,
  inviteStudentToClassroom,
  listClassroomActivities,
  listClassroomClasses,
  publishApprovedClassroomActivity,
  removeClassroomMember,
  requestJoinClassroom,
  respondToClassroomMembership,
  syncClassroomProfile,
  updateClassroomActivity,
} from "../services/ai";
import { getLocalizedSubjects, getSubjectDisplayName, validateTopicInput } from "../lib/subjects";
import { extractDocxText, parseDocxQuestions, parsePlainTextQuestions } from "../lib/question-document";
import type {
  ClassroomActivitySummary,
  ClassroomReferenceMaterial,
  ClassroomAssessmentFormat,
  ClassroomExitPolicy,
  ClassroomDeliveryMode,
  OfflineExamDeploymentFormat,
  OfflineExamResponseMode,
  ClassroomActivityType,
  ClassroomClassDetailsResponse,
  ClassroomMemberSummary,
  ClassroomQuestionOrderMode,
  ClassroomResultVisibility,
  ClassroomSummary,
  Difficulty,
  Question,
  QuestionFocusMode,
  Subject,
  UserProfile,
} from "../types/app";

const difficultyOptions: Difficulty[] = ["Beginner", "Intermediate", "Advanced", "Expert"];

function toSubjectId(value: string) {
  return `custom-${value.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "subject"}`;
}

function parseCustomTopicLabels(value: string) {
  const seen = new Set<string>();
  return value
    .split(/[,;\n]+/)
    .map((topic) => topic.trim())
    .filter((topic) => {
      if (!topic) return false;
      const key = topic.toLowerCase();
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
}

function parseDateTimeInput(dateText: string, timeText: string) {
  if (!dateText.trim() || !timeText.trim()) {
    return null;
  }

  const candidate = new Date(`${dateText.trim()}T${timeText.trim()}:00`);
  return Number.isNaN(candidate.getTime()) ? null : candidate.getTime();
}

function formatLocalDateValue(date: Date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function parseLocalDateValue(value: string) {
  const [year, month, day] = value.split("-").map(Number);
  if (!year || !month || !day) {
    return null;
  }

  const date = new Date(year, month - 1, day);
  return Number.isNaN(date.getTime()) ? null : date;
}

function getMonthStart(date: Date) {
  return new Date(date.getFullYear(), date.getMonth(), 1);
}

function addMonths(date: Date, count: number) {
  return new Date(date.getFullYear(), date.getMonth() + count, 1);
}

function canEditScheduledActivity(activity: ClassroomActivitySummary) {
  if (!isTimedActivity(activity.type)) {
    return true;
  }

  return activity.startAt - Date.now() > 5 * 60 * 1000;
}

function isTimedActivity(type: ClassroomActivityType) {
  return type === "test" || type === "exam";
}

function activityTypeLabel(type: ClassroomActivityType, language: UserProfile["language"]) {
  return type === "exam" ? "Exam" : type === "test" ? t(language, "testType") : t(language, "assignmentType");
}

function confirmDestructiveAction(title: string, message: string, onConfirm: () => void) {
  if (Platform.OS === "web") {
    if (globalThis.confirm(`${title}\n\n${message}`)) onConfirm();
    return;
  }
  Alert.alert(title, message, [
    { text: "Cancel", style: "cancel" },
    { text: "Delete", style: "destructive", onPress: onConfirm },
  ]);
}

export default function ClassroomScreen() {
  const params = useLocalSearchParams<{ joinCode?: string }>();
  const hydratingActivityRef = useRef(false);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [classes, setClasses] = useState<ClassroomSummary[]>([]);
  const [activities, setActivities] = useState<ClassroomActivitySummary[]>([]);
  const [selectedClassDetails, setSelectedClassDetails] = useState<ClassroomClassDetailsResponse | null>(null);
  const [selectedClassId, setSelectedClassId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [classroomLoadError, setClassroomLoadError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [newClassName, setNewClassName] = useState("");
  const [schoolTeacherCode, setSchoolTeacherCode] = useState("");
  const [schoolClassMessage, setSchoolClassMessage] = useState("");
  const [joinCode, setJoinCode] = useState("");
  const [inviteStudentId, setInviteStudentId] = useState("");
  const [assignmentTitle, setAssignmentTitle] = useState("");
  const [editingActivityId, setEditingActivityId] = useState<string | null>(null);
  const [activityType, setActivityType] = useState<ClassroomActivityType>("assignment");
  const [grade, setGrade] = useState(appVariant.allowedGrades[0] ?? "Grade 6");
  const [activityGradePickerOpen, setActivityGradePickerOpen] = useState(false);
  const [level, setLevel] = useState("1");
  const [difficulty, setDifficulty] = useState<Difficulty>(appVariant.defaultDifficulty);
  const [focusMode, setFocusMode] = useState<QuestionFocusMode>("general");
  const [subjectId, setSubjectId] = useState(appVariant.allowedSubjectIds[0] ?? "");
  const [topicIds, setTopicIds] = useState<string[]>([]);
  const [useCustomSubject, setUseCustomSubject] = useState(false);
  const [useCustomTopic, setUseCustomTopic] = useState(false);
  const [customSubjectName, setCustomSubjectName] = useState("");
  const [customTopicLabel, setCustomTopicLabel] = useState("");
  const [questionCount, setQuestionCount] = useState("5");
  const [objectiveQuestionCount, setObjectiveQuestionCount] = useState("3");
  const [writtenQuestionCount, setWrittenQuestionCount] = useState("2");
  const [durationSeconds, setDurationSeconds] = useState("600");
  const [deadlineDate, setDeadlineDate] = useState("");
  const [deadlineTime, setDeadlineTime] = useState("");
  const [startDate, setStartDate] = useState("");
  const [startTime, setStartTime] = useState("");
  const [resultVisibility, setResultVisibility] = useState<ClassroomResultVisibility>("private");
  const [questionOrderMode, setQuestionOrderMode] = useState<ClassroomQuestionOrderMode>("same");
  const [assessmentMode, setAssessmentMode] = useState<"standard" | "cbt">("standard");
  const [assessmentFormat, setAssessmentFormat] = useState<ClassroomAssessmentFormat>("objective");
  const [exitPolicy, setExitPolicy] = useState<ClassroomExitPolicy>("warn_record");
  const [assessmentFormatDropdownOpen, setAssessmentFormatDropdownOpen] = useState(false);
  const [exitPolicyDropdownOpen, setExitPolicyDropdownOpen] = useState(false);
  const [attemptsAllowed, setAttemptsAllowed] = useState("1");
  const [navigationMode, setNavigationMode] = useState<"free" | "linear">("free");
  const [randomizeOptions, setRandomizeOptions] = useState(false);
  const [passMark, setPassMark] = useState("50");
  const [cbtInstructions, setCbtInstructions] = useState("");
  const [cbtAccessCode, setCbtAccessCode] = useState("");
  const [deliveryMode, setDeliveryMode] = useState<ClassroomDeliveryMode>("online");
  const [deploymentFormat, setDeploymentFormat] = useState<OfflineExamDeploymentFormat>("android");
  const [offlineResponseMode, setOfflineResponseMode] = useState<OfflineExamResponseMode>("paper");
  const [packageExpiryDate, setPackageExpiryDate] = useState("");
  const [packageExpiryTime, setPackageExpiryTime] = useState("");
  const [offlineMaxDevices, setOfflineMaxDevices] = useState("50");
  const [includeTeacherPackage, setIncludeTeacherPackage] = useState(true);
  const [allowLocalResponseExport, setAllowLocalResponseExport] = useState(true);
  const [showOfflineQuestionPoints, setShowOfflineQuestionPoints] = useState(true);
  const [activityAccessCodes, setActivityAccessCodes] = useState<Record<string, string>>({});
  const [candidateQuestions, setCandidateQuestions] = useState<Question[]>([]);
  const [acceptedQuestions, setAcceptedQuestions] = useState<Question[]>([]);
  const [candidateLoadError, setCandidateLoadError] = useState<string | null>(null);
  const [isReviewingQuestions, setIsReviewingQuestions] = useState(false);
  const [reviewPage, setReviewPage] = useState(0);
  const [showCustomQuestionForm, setShowCustomQuestionForm] = useState(false);
  const [customQuestionPrompt, setCustomQuestionPrompt] = useState("");
  const [customQuestionOptions, setCustomQuestionOptions] = useState(["", "", "", ""]);
  const [customQuestionAnswerIndex, setCustomQuestionAnswerIndex] = useState<number | null>(null);
  const [customQuestionExplanation, setCustomQuestionExplanation] = useState("");
  const [customQuestionType, setCustomQuestionType] = useState<"objective" | "written">("objective");
  const [customQuestionPoints, setCustomQuestionPoints] = useState("1");
  const [questionPointsDrafts, setQuestionPointsDrafts] = useState<Record<string, string>>({});
  const [customQuestionMarkingGuide, setCustomQuestionMarkingGuide] = useState("");
  const [customQuestionMaxWords, setCustomQuestionMaxWords] = useState("500");
  const [customQuestionImage, setCustomQuestionImage] = useState<Question["image"]>();
  const [referenceMaterials, setReferenceMaterials] = useState<ClassroomReferenceMaterial[]>([]);
  const [activeReferenceMaterialId, setActiveReferenceMaterialId] = useState<string | null>(null);
  const [referenceTitle, setReferenceTitle] = useState("");
  const [referenceInstructions, setReferenceInstructions] = useState("");
  const [referenceContent, setReferenceContent] = useState("");
  const [referenceImage, setReferenceImage] = useState<Question["image"]>();
  const [showReferenceForm, setShowReferenceForm] = useState(false);
  const [importingReferenceDocument, setImportingReferenceDocument] = useState(false);
  const [importingQuestionDocument, setImportingQuestionDocument] = useState(false);
  const [candidateLoading, setCandidateLoading] = useState(false);
  const [hasStartedQuestionSelection, setHasStartedQuestionSelection] = useState(false);
  const [publishingAssignment, setPublishingAssignment] = useState(false);
  const [administratorReviewRequired, setAdministratorReviewRequired] = useState(false);
  const [administratorReviewLocked, setAdministratorReviewLocked] = useState(false);
  const [activityPublishError, setActivityPublishError] = useState<string | null>(null);
  const [classActionLoading, setClassActionLoading] = useState(false);
  const [openPicker, setOpenPicker] = useState<"startDate" | "startTime" | "deadlineDate" | "deadlineTime" | null>(null);
  const [pickerMonth, setPickerMonth] = useState(() => getMonthStart(new Date()));
  const [pickerHour, setPickerHour] = useState("00");
  const [pickerMinute, setPickerMinute] = useState("00");
  const [managementExpanded, setManagementExpanded] = useState(true);
  const [activityExpanded, setActivityExpanded] = useState(true);
  const [activityDetailsExpanded, setActivityDetailsExpanded] = useState(true);
  const [premiumBlocked, setPremiumBlocked] = useState(false);
  const [showInviteLinkOptions, setShowInviteLinkOptions] = useState(false);
  const [classroomPage, setClassroomPage] = useState<"activities" | "notes" | "chat">("activities");

  const language = profile?.language ?? "en";
  const activityGradeOptions = useMemo(
    () => profile?.schoolId && profile.schoolClassNaming?.names.length ? profile.schoolClassNaming.names : appVariant.allowedGrades,
    [profile?.schoolClassNaming?.names, profile?.schoolId]
  );
  const hourOptions = useMemo(() => Array.from({ length: 24 }, (_, hour) => String(hour).padStart(2, "0")), []);
  const minuteOptions = useMemo(() => Array.from({ length: 60 }, (_, minute) => String(minute).padStart(2, "0")), []);
  const quarterHourOptions = useMemo(
    () =>
      Array.from({ length: 24 * 4 }, (_, index) => {
        const hour = String(Math.floor(index / 4)).padStart(2, "0");
        const minute = String((index % 4) * 15).padStart(2, "0");
        return `${hour}:${minute}`;
      }),
    []
  );
  const localizedSubjects = useMemo(() => getLocalizedSubjects(language), [language]);
  const selectedSubject = useMemo(
    () => localizedSubjects.find((subject) => subject.id === subjectId) ?? localizedSubjects[0] ?? null,
    [localizedSubjects, subjectId]
  );
  const selectedPresetTopicLabels = useMemo(
    () =>
      topicIds
        .map((topicId) => selectedSubject?.topics.find((topic) => topic.id === topicId)?.label)
        .filter((label): label is string => Boolean(label)),
    [selectedSubject, topicIds]
  );
  const combinedTopicPreview = useMemo(() => {
    const labels = [
      ...selectedPresetTopicLabels,
      ...(useCustomTopic ? parseCustomTopicLabels(customTopicLabel) : []),
    ];
    const seen = new Set<string>();
    return labels.filter((label) => {
      const key = label.toLowerCase();
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  }, [customTopicLabel, selectedPresetTopicLabels, useCustomTopic]);
  const isUsingCustomTopic = focusMode === "topic" && (useCustomSubject || useCustomTopic);
  const resolvedActivitySubject = useMemo((): Subject | null => {
    if (useCustomSubject) {
      const name = customSubjectName.trim();
      if (!name) {
        return null;
      }

      return {
        id: toSubjectId(name),
        name,
        tagline: "Custom subject",
        icon: "book-open-variant",
        accent: ["#0E5C63", "#7EE2D9"],
        description: "Teacher-defined subject",
        aiPromptHint: `Treat ${name} as a teacher-defined subject or course. Keep the questions aligned to the teacher's chosen grade, level, difficulty, and topic focus.`,
        topics: parseCustomTopicLabels(customTopicLabel).map((topicLabel) => ({
          id: `custom-topic-${toSubjectId(topicLabel)}`,
          label: topicLabel,
          description: "Teacher-defined topic",
          keywords: [topicLabel.toLowerCase()],
        })),
      };
    }

    return selectedSubject;
  }, [customSubjectName, customTopicLabel, selectedSubject, useCustomSubject]);
  const selectedClass = useMemo(
    () => classes.find((entry) => entry.classId === selectedClassId) ?? classes[0] ?? null,
    [classes, selectedClassId]
  );
  useEffect(() => {
    if (!selectedClass?.subjectName) return;
    if (selectedClass.subjectId && localizedSubjects.some((subject) => subject.id === selectedClass.subjectId)) {
      setUseCustomSubject(false);
      setSubjectId(selectedClass.subjectId);
      return;
    }
    setUseCustomSubject(true);
    setCustomSubjectName(selectedClass.subjectName);
  }, [localizedSubjects, selectedClass?.classId, selectedClass?.subjectId, selectedClass?.subjectName]);
  const pendingTeacherApprovals = useMemo(
    () => selectedClassDetails?.classroom.pendingTeacherApprovals ?? selectedClass?.pendingTeacherApprovals ?? [],
    [selectedClassDetails, selectedClass]
  );
  const pendingStudentInvites = useMemo(() => {
    if (!profile) {
      return [];
    }

    return classes.flatMap((entry) =>
      entry.pendingStudentApprovals
        .filter((membership) => membership.profileId === profile.id)
        .map((membership) => ({ classroom: entry, membership }))
    );
  }, [classes, profile]);
  const desiredQuestionCount = Math.max(1, Number(questionCount) || 5);
  const parsedObjectiveQuestionCount = Number(objectiveQuestionCount);
  const parsedWrittenQuestionCount = Number(writtenQuestionCount);
  const mixedQuestionCountsValid =
    Number.isInteger(parsedObjectiveQuestionCount) &&
    Number.isInteger(parsedWrittenQuestionCount) &&
    parsedObjectiveQuestionCount > 0 &&
    parsedWrittenQuestionCount > 0 &&
    parsedObjectiveQuestionCount + parsedWrittenQuestionCount === desiredQuestionCount;
  const desiredObjectiveQuestionCount = assessmentFormat === "objective"
    ? desiredQuestionCount
    : assessmentFormat === "mixed" && mixedQuestionCountsValid
      ? parsedObjectiveQuestionCount
      : 0;
  const desiredWrittenQuestionCount = assessmentFormat === "written"
    ? desiredQuestionCount
    : assessmentFormat === "mixed" && mixedQuestionCountsValid
      ? parsedWrittenQuestionCount
      : 0;
  const acceptedObjectiveQuestionCount = acceptedQuestions.filter((question) => question.type !== "written").length;
  const acceptedWrittenQuestionCount = acceptedQuestions.filter((question) => question.type === "written").length;
  const nextCandidateType: "objective" | "written" = assessmentFormat === "written"
    ? "written"
    : assessmentFormat === "mixed" && acceptedObjectiveQuestionCount >= desiredObjectiveQuestionCount
      ? "written"
      : "objective";
  const remainingQuestionsOfNextType = nextCandidateType === "written"
    ? desiredWrittenQuestionCount - acceptedWrittenQuestionCount
    : desiredObjectiveQuestionCount - acceptedObjectiveQuestionCount;
  const currentCandidateQuestion = candidateQuestions.find((question) => {
    if (question.type === "written") return acceptedWrittenQuestionCount < desiredWrittenQuestionCount;
    return acceptedObjectiveQuestionCount < desiredObjectiveQuestionCount;
  }) ?? null;

  useEffect(() => {
    if (assessmentFormat !== "mixed" || !mixedQuestionCountsValid) return;
    if (acceptedObjectiveQuestionCount >= desiredObjectiveQuestionCount) {
      setCustomQuestionType("written");
    } else if (acceptedWrittenQuestionCount >= desiredWrittenQuestionCount) {
      setCustomQuestionType("objective");
    }
  }, [
    acceptedObjectiveQuestionCount,
    acceptedWrittenQuestionCount,
    assessmentFormat,
    desiredObjectiveQuestionCount,
    desiredWrittenQuestionCount,
    mixedQuestionCountsValid,
  ]);
  const reviewQuestions = acceptedQuestions.slice(reviewPage * 5, reviewPage * 5 + 5);
  const reviewPageCount = Math.max(1, Math.ceil(acceptedQuestions.length / 5));
  const activeMembers = useMemo(
    () => (selectedClassDetails?.members ?? []).filter((member) => member.status === "active"),
    [selectedClassDetails]
  );
  const computedTestDurationMinutes = useMemo(() => {
    if (!isTimedActivity(activityType)) {
      return 0;
    }

    const seconds = Math.max(0, Number(durationSeconds) || 0);
    if (seconds <= 0) {
      return 0;
    }

    return Math.max(1, Math.ceil(seconds / 60));
  }, [activityType, durationSeconds]);
  const computedTestEndAt = useMemo(() => {
    if (!isTimedActivity(activityType)) {
      return null;
    }

    const parsedStart = parseDateTimeInput(startDate, startTime);
    const seconds = Math.max(0, Number(durationSeconds) || 0);
    if (!parsedStart || seconds <= 0) {
      return null;
    }

    return parsedStart + seconds * 1000;
  }, [activityType, durationSeconds, startDate, startTime]);
  const computedTestEndTimeLabel = useMemo(() => {
    if (!computedTestEndAt) {
      return "Set start time and duration";
    }

    const endDate = new Date(computedTestEndAt);
    const hours = String(endDate.getHours()).padStart(2, "0");
    const minutes = String(endDate.getMinutes()).padStart(2, "0");
    const seconds = String(endDate.getSeconds()).padStart(2, "0");
    return `${hours}:${minutes}:${seconds}`;
  }, [computedTestEndAt]);
  const calendarDays = useMemo(() => {
    const monthStart = getMonthStart(pickerMonth);
    const firstWeekday = monthStart.getDay();
    const firstCell = new Date(monthStart);
    firstCell.setDate(monthStart.getDate() - firstWeekday);

    return Array.from({ length: 42 }, (_, index) => {
      const date = new Date(firstCell);
      date.setDate(firstCell.getDate() + index);
      return {
        key: `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`,
        date,
        value: formatLocalDateValue(date),
        inMonth: date.getMonth() === monthStart.getMonth(),
      };
    });
  }, [pickerMonth]);
  const minimumCalendarMonth = useMemo(() => getMonthStart(new Date()), []);
  const canGoToPreviousMonth = pickerMonth.getTime() > minimumCalendarMonth.getTime();
  const visibleActivities = useMemo(() => {
    if (profile?.role === "teacher" && selectedClass) {
      return activities.filter((activity) => activity.classId === selectedClass.classId);
    }

    return activities;
  }, [activities, profile?.role, selectedClass]);

  useEffect(() => {
    if (activityGradeOptions.length > 0 && !activityGradeOptions.includes(grade)) setGrade(activityGradeOptions[0]);
  }, [activityGradeOptions, grade]);

  useEffect(() => {
    if (hydratingActivityRef.current) {
      hydratingActivityRef.current = false;
      return;
    }

    setCandidateQuestions([]);
    setAcceptedQuestions([]);
    setQuestionPointsDrafts({});
    setCandidateLoadError(null);
    setIsReviewingQuestions(false);
    setReviewPage(0);
    setHasStartedQuestionSelection(false);
  }, [activityType, customSubjectName, customTopicLabel, difficulty, focusMode, grade, level, questionCount, questionOrderMode, resultVisibility, subjectId, topicIds, useCustomSubject, useCustomTopic]);

  useEffect(() => {
    if (!isTimedActivity(activityType)) {
      return;
    }

    if (!startDate) {
      const today = formatLocalDateValue(new Date());
      setStartDate(today);
    }
  }, [activityType, startDate]);

  useEffect(() => {
    if (!hasStartedQuestionSelection || candidateLoading || acceptedQuestions.length >= desiredQuestionCount) {
      return;
    }

    if (candidateQuestions.length > 0) {
      return;
    }

    void generateCandidates();
  }, [acceptedQuestions.length, candidateLoading, candidateQuestions.length, desiredQuestionCount, hasStartedQuestionSelection]);

  useEffect(() => {
    if (!profile || !selectedClassId) {
      setSelectedClassDetails(null);
      return;
    }

    let cancelled = false;
    void (async () => {
      try {
        const details = await getClassroomDetails({
          profile,
          classId: selectedClassId,
        });
        if (!cancelled) {
          setSelectedClassDetails(details);
        }
      } catch {
        if (!cancelled) {
          setSelectedClassDetails(null);
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [profile, selectedClassId]);

  useFocusEffect(
    useCallback(() => {
      void loadData();
    }, [])
  );

  useEffect(() => {
    if (typeof params.joinCode === "string" && params.joinCode.trim()) {
      setJoinCode(params.joinCode.trim().toUpperCase());
    }
  }, [params.joinCode]);

  const loadData = async () => {
    setLoading(true);
    const state = await readAppState();
    if (!state.isAuthenticated) {
      router.replace({ pathname: "/signup" } as never);
      return;
    }

    let activeProfile = state.profiles.find((entry) => entry.id === state.currentProfileId) ?? null;

    if (!activeProfile) {
      setProfile(null);
      setLoading(false);
      return;
    }

    if (activeProfile.schoolMembershipId) activeProfile = await refreshSchoolProfileAccess(activeProfile);

    const schoolPackageAccess = getAcademicPackageAccess(activeProfile, "academic.school");
    if (!schoolPackageAccess.allowed) {
      setLoading(false);
      Alert.alert(schoolPackageAccess.title, schoolPackageAccess.message);
      router.replace("/" as never);
      return;
    }

    if (!activeProfile.schoolMembershipId && !canUseClassroom(state.subscriptionTier)) {
      setPremiumBlocked(true);
      setLoading(false);
      return;
    }
    setPremiumBlocked(false);

    try {
      setProfile(activeProfile);
      await syncClassroomProfile({ profile: activeProfile });
      const [nextClasses, nextActivities] = await Promise.all([
        listClassroomClasses({ profile: activeProfile }),
        listClassroomActivities({ profile: activeProfile }),
      ]);
      setClasses(nextClasses.classes);
      setActivities(nextActivities.activities);
      setSelectedClassId((current) =>
        nextClasses.classes.some((entry) => entry.classId === current) ? current : nextClasses.classes[0]?.classId ?? null
      );
      setClassroomLoadError(null);
    } catch (error) {
      const message = error instanceof Error ? error.message : t(language, "classroomLoadFailed");
      setClassroomLoadError(message);
      Alert.alert(t(language, "classroomTitle"), message);
    } finally {
      setLoading(false);
    }
  };

  const refreshClassroomData = async () => {
    if (!profile) {
      return;
    }

    const [nextClasses, nextActivities] = await Promise.all([
      listClassroomClasses({ profile }),
      listClassroomActivities({ profile }),
    ]);
    setClasses(nextClasses.classes);
    setActivities(nextActivities.activities);
    const nextSelectedClassId = nextClasses.classes.some((entry) => entry.classId === selectedClassId)
      ? selectedClassId
      : nextClasses.classes[0]?.classId ?? null;
    setSelectedClassId(nextSelectedClassId);

    if (nextSelectedClassId) {
      const details = await getClassroomDetails({
        profile,
        classId: nextSelectedClassId,
      });
      setSelectedClassDetails(details);
    } else {
      setSelectedClassDetails(null);
    }
  };

  const openDatePicker = (picker: "startDate" | "deadlineDate") => {
    const currentValue =
      picker === "startDate" ? startDate : deadlineDate;
    const parsed = currentValue ? parseLocalDateValue(currentValue) : null;
    setPickerMonth(getMonthStart(parsed ?? new Date()));
    setOpenPicker(picker);
  };

  const selectDateValue = (value: string) => {
    if (openPicker === "startDate") {
      setStartDate(value);
    } else if (openPicker === "deadlineDate") {
      setDeadlineDate(value);
    }

    setOpenPicker(null);
  };

  const resetActivityBuilder = () => {
    setEditingActivityId(null);
    setAssignmentTitle("");
    setAcceptedQuestions([]);
    setCandidateQuestions([]);
    setQuestionPointsDrafts({});
    setIsReviewingQuestions(false);
    setReviewPage(0);
    setDeadlineDate("");
    setDeadlineTime("");
    setStartDate("");
    setStartTime("");
    setDurationSeconds("600");
    setCustomSubjectName("");
    setCustomTopicLabel("");
    setUseCustomSubject(false);
    setUseCustomTopic(false);
    setTopicIds([]);
    setShowCustomQuestionForm(false);
    setHasStartedQuestionSelection(false);
    setActivityPublishError(null);
    setOpenPicker(null);
    setCustomQuestionAnswerIndex(null);
    setCustomQuestionPrompt("");
    setCustomQuestionOptions(["", "", "", ""]);
    setCustomQuestionExplanation("");
    setAssessmentMode("standard");
    setAssessmentFormat("objective");
    setObjectiveQuestionCount("3");
    setWrittenQuestionCount("2");
    setExitPolicy("warn_record");
    setAssessmentFormatDropdownOpen(false);
    setExitPolicyDropdownOpen(false);
    setAttemptsAllowed("1");
    setNavigationMode("free");
    setRandomizeOptions(false);
    setPassMark("50");
    setCbtInstructions("");
    setCbtAccessCode("");
    setDeliveryMode("online");
    setDeploymentFormat("android");
    setOfflineResponseMode("paper");
    setPackageExpiryDate("");
    setPackageExpiryTime("");
    setOfflineMaxDevices("50");
    setIncludeTeacherPackage(true);
    setAllowLocalResponseExport(true);
    setShowOfflineQuestionPoints(true);
    setCustomQuestionType("objective");
    setCustomQuestionPoints("1");
    setCustomQuestionMarkingGuide("");
    setCustomQuestionMaxWords("500");
    setCustomQuestionImage(undefined);
    setReferenceMaterials([]);
    setActiveReferenceMaterialId(null);
    setReferenceTitle("");
    setReferenceInstructions("");
    setReferenceContent("");
    setReferenceImage(undefined);
    setShowReferenceForm(false);
    setImportingReferenceDocument(false);
    setAdministratorReviewRequired(false);
    setAdministratorReviewLocked(false);
  };

  const selectAssessmentFormat = (value: ClassroomAssessmentFormat) => {
    setAssessmentFormat(value);
    setCustomQuestionType(value === "written" ? "written" : "objective");
    setCandidateQuestions([]);
    setCandidateLoadError(null);
    setActivityPublishError(null);
    if (value === "mixed") {
      const selectedObjectiveCount = acceptedQuestions.filter((question) => question.type !== "written").length;
      const selectedWrittenCount = acceptedQuestions.filter((question) => question.type === "written").length;
      if (
        selectedObjectiveCount > 0 &&
        selectedWrittenCount > 0 &&
        selectedObjectiveCount + selectedWrittenCount === desiredQuestionCount
      ) {
        setObjectiveQuestionCount(String(selectedObjectiveCount));
        setWrittenQuestionCount(String(selectedWrittenCount));
      } else {
        const objectiveCount = Math.max(1, Math.ceil(desiredQuestionCount / 2));
        setObjectiveQuestionCount(String(objectiveCount));
        setWrittenQuestionCount(String(Math.max(1, desiredQuestionCount - objectiveCount)));
      }
    }
    setAssessmentFormatDropdownOpen(false);
  };

  const copyClassCode = async (classCode: string) => {
    if (!classCode) { setSchoolClassMessage("Generate the student join code first."); return; }
    try {
      await Clipboard.setStringAsync(classCode);
      Alert.alert(t(language, "classroomTitle"), t(language, "copyClassCodeSuccess"));
    } catch {
      Alert.alert(t(language, "classroomTitle"), t(language, "copyClassCodeFailure"));
    }
  };

  const shareClassInvitation = async (
    channel: "whatsapp" | "email" | "telegram" | "sms" | "more" | "copy"
  ) => {
    if (!selectedClass) {
      return;
    }

    if (!selectedClass.classCode) { setSchoolClassMessage("Generate the student join code before sharing invitations."); return; }
    const link = createClassroomInvitationLink(selectedClass.classCode, selectedClass.className);
    const message = createClassroomInvitationMessage(selectedClass.className, selectedClass.classCode);

    try {
      if (channel === "copy") {
        await Clipboard.setStringAsync(link);
        Alert.alert(t(language, "classroomTitle"), t(language, "inviteLinkCopied"));
        return;
      }

      if (channel === "more") {
        await Share.share({ title: t(language, "shareClassInvite"), message, url: link });
        return;
      }

      const encodedMessage = encodeURIComponent(message);
      const encodedLink = encodeURIComponent(link);
      const target =
        channel === "whatsapp"
          ? `https://wa.me/?text=${encodedMessage}`
          : channel === "telegram"
            ? `https://t.me/share/url?url=${encodedLink}&text=${encodeURIComponent(`Join ${selectedClass.className} on ${appVariant.appName}. Class code: ${selectedClass.classCode}`)}`
            : channel === "email"
              ? `mailto:?subject=${encodeURIComponent(`Join ${selectedClass.className} on ${appVariant.appName}`)}&body=${encodedMessage}`
              : `${Platform.OS === "ios" ? "sms:&body=" : "sms:?body="}${encodedMessage}`;
      await Linking.openURL(target);
    } catch {
      await Share.share({ title: t(language, "shareClassInvite"), message, url: link }).catch(() => undefined);
    }
  };

  const copyQuiksId = async () => {
    if (!profile?.quiksId) {
      return;
    }

    try {
      await Clipboard.setStringAsync(profile.quiksId);
      Alert.alert(t(language, "classroomTitle"), `${t(language, "quiksIdLabel")} copied.`);
    } catch {
      Alert.alert(t(language, "classroomTitle"), `Unable to copy ${t(language, "quiksIdLabel")}.`);
    }
  };

  const openTimePicker = (picker: "startTime" | "deadlineTime") => {
    const currentValue = picker === "startTime" ? startTime : deadlineTime;
    const [hour = "00", minute = "00"] = currentValue ? currentValue.split(":") : ["00", "00"];
    setPickerHour(hour);
    setPickerMinute(minute);
    setOpenPicker(picker);
  };

  const confirmTimeValue = () => {
    const value = `${pickerHour}:${pickerMinute}`;
    if (openPicker === "startTime") {
      setStartTime(value);
    } else if (openPicker === "deadlineTime") {
      setDeadlineTime(value);
    }
    setOpenPicker(null);
  };

  const openSchoolClass = async (action: "claim" | "student-code") => {
    if (!profile || saving) return;
    setSaving(true); setSchoolClassMessage("");
    try {
      const result = await manageSchoolTeacherClass(action, { teacherProfile: profile, classCode: action === "claim" ? schoolTeacherCode.trim() : undefined, classId: action === "student-code" ? selectedClassId ?? undefined : undefined });
      setSchoolTeacherCode("");
      await refreshClassroomData();
      setSelectedClassId(result.classroom.classId);
      setSchoolClassMessage(action === "claim" ? "School class opened. Select it below to manage activities, notes and students." : `Student code: ${result.classroom.classCode}. Share it with your students.`);
    } catch (e) { setSchoolClassMessage(e instanceof Error ? e.message : "Unable to open school class."); }
    finally { setSaving(false); }
  };

  const createClass = async () => {
    if (!profile || !newClassName.trim()) {
      Alert.alert(t(language, "classroomTitle"), t(language, "enterClassNameFirst"));
      return;
    }

    setSaving(true);
    try {
      await createClassroomClass({
        teacherProfile: profile,
        className: newClassName.trim(),
      });
      setNewClassName("");
      await refreshClassroomData();
    } catch (error) {
      Alert.alert(t(language, "classroomTitle"), error instanceof Error ? error.message : t(language, "unableCreateClass"));
    } finally {
      setSaving(false);
    }
  };

  const removeClass = (classroom: ClassroomSummary) => {
    if (!profile) return;
    confirmDestructiveAction(
      "Delete class?",
      `This permanently deletes “${classroom.className}”, its members, tests, assignments, submissions, lesson notes, and chat history.`,
      () => void (async () => {
        setClassActionLoading(true);
        try {
          await deleteClassroomClass({ teacherProfile: profile, classId: classroom.classId });
          if (selectedClassId === classroom.classId) setSelectedClassId(null);
          setClassroomPage("activities");
          await refreshClassroomData();
        } catch (error) {
          Alert.alert("Could not delete class", error instanceof Error ? error.message : "Please try again.");
        } finally {
          setClassActionLoading(false);
        }
      })()
    );
  };

  const requestJoin = async () => {
    if (!profile || !joinCode.trim()) {
      Alert.alert(t(language, "classroomTitle"), t(language, "enterClassCodeFirst"));
      return;
    }

    setSaving(true);
    try {
      const response = await requestJoinClassroom({
        studentProfile: profile,
        classCode: joinCode.trim(),
      });
      Alert.alert(t(language, "joinRequestSent"), response.message);
      setJoinCode("");
      await refreshClassroomData();
    } catch (error) {
      Alert.alert(t(language, "classroomTitle"), error instanceof Error ? error.message : t(language, "unableSendJoinRequest"));
    } finally {
      setSaving(false);
    }
  };

  const inviteStudent = async () => {
    if (!profile || !selectedClass || !inviteStudentId.trim()) {
      Alert.alert(t(language, "classroomTitle"), t(language, "selectClassAndStudentFirst"));
      return;
    }

    setSaving(true);
    try {
      const response = await inviteStudentToClassroom({
        teacherProfile: profile,
        classId: selectedClass.classId,
        studentQuiksId: inviteStudentId.trim(),
      });
      Alert.alert(t(language, "inviteSent"), response.message);
      setInviteStudentId("");
      await refreshClassroomData();
    } catch (error) {
      Alert.alert(t(language, "classroomTitle"), error instanceof Error ? error.message : t(language, "unableInviteStudent"));
    } finally {
      setSaving(false);
    }
  };

  const removeMember = async (membership: ClassroomMemberSummary) => {
    if (!profile || !selectedClass) {
      return;
    }

    setClassActionLoading(true);
    try {
      await removeClassroomMember({
        teacherProfile: profile,
        classId: selectedClass.classId,
        membershipId: membership.membershipId,
      });
      await refreshClassroomData();
    } catch (error) {
      Alert.alert(t(language, "classroomTitle"), error instanceof Error ? error.message : t(language, "unableRemoveMember"));
    } finally {
      setClassActionLoading(false);
    }
  };

  const respondToMembership = async (
    classroom: ClassroomSummary,
    membership: ClassroomMemberSummary,
    decision: "approve" | "reject"
  ) => {
    if (!profile) {
      return;
    }

    setSaving(true);
    try {
      await respondToClassroomMembership({
        actorProfile: profile,
        classId: classroom.classId,
        membershipId: membership.membershipId,
        decision,
      });
      await refreshClassroomData();
    } catch (error) {
      Alert.alert(t(language, "classroomTitle"), error instanceof Error ? error.message : t(language, "unableUpdateRequest"));
    } finally {
      setSaving(false);
    }
  };

  const resolveActivityTopicSelection = (alertTitle: string, onValidationError?: (message: string) => void) => {
    const reportTopicError = (message: string) => {
      onValidationError?.(message);
      Alert.alert(alertTitle, message);
    };

    if (focusMode !== "topic") {
      return { topicIds: [] as string[], topicLabels: [] as string[] };
    }

    if (!resolvedActivitySubject) return null;

    const customTopicLabels = parseCustomTopicLabels(customTopicLabel);

    if (useCustomSubject) {
      if (customTopicLabels.length === 0) {
        reportTopicError(t(language, "enterCustomTopicFirst"));
        return null;
      }
      return { topicIds: [] as string[], topicLabels: customTopicLabels };
    }

    const resolvedTopicIds = [...topicIds];
    const resolvedTopicLabels = [...selectedPresetTopicLabels];

    if (useCustomTopic) {
      if (customTopicLabels.length === 0) {
        reportTopicError(t(language, "enterCustomTopicFirst"));
        return null;
      }

      for (const customLabel of customTopicLabels) {
        const freshTopicValidation = validateTopicInput(resolvedActivitySubject, customLabel, language);
        if (freshTopicValidation.status === "wrong-subject") {
          reportTopicError(
            t(language, "customTopicWrongSubject", {
              topic: freshTopicValidation.input,
              subject: resolvedActivitySubject.name,
              matchedSubject: freshTopicValidation.matchedSubjectName ?? "another subject",
            })
          );
          return null;
        }

        if (freshTopicValidation.status === "valid") {
          if (freshTopicValidation.matchedTopicId && !resolvedTopicIds.includes(freshTopicValidation.matchedTopicId)) {
            resolvedTopicIds.push(freshTopicValidation.matchedTopicId);
          }
          if (
            freshTopicValidation.matchedTopicLabel &&
            !resolvedTopicLabels.some(
              (label) => label.toLowerCase() === freshTopicValidation.matchedTopicLabel?.toLowerCase()
            )
          ) {
            resolvedTopicLabels.push(freshTopicValidation.matchedTopicLabel);
          }
        } else if (!resolvedTopicLabels.some((label) => label.toLowerCase() === customLabel.toLowerCase())) {
          resolvedTopicLabels.push(customLabel);
        }
      }
    }

    if (resolvedTopicIds.length === 0 && resolvedTopicLabels.length === 0) {
      reportTopicError(t(language, "selectAtLeastOneTopic"));
      return null;
    }

    return { topicIds: resolvedTopicIds, topicLabels: resolvedTopicLabels };
  };

  const generateCandidates = async () => {
    if (!profile || !selectedClass || !resolvedActivitySubject) {
      setCandidateLoadError(t(language, "unableLoadCandidateQuestions"));
      return;
    }

    const topicSelection = resolveActivityTopicSelection(t(language, "questionSelectionTitle"));
    if (!topicSelection) return;
    const requestTopicIds = topicSelection.topicIds;
    const requestTopicLabels = topicSelection.topicLabels;

    if (assessmentFormat === "mixed" && !mixedQuestionCountsValid) {
      const message = `Objective and written question counts must both be at least 1 and add up to ${desiredQuestionCount}.`;
      setCandidateLoadError(message);
      Alert.alert("Question split", message);
      return;
    }

    if (remainingQuestionsOfNextType <= 0) {
      const message = "The selected number of objective and written questions has already been reached.";
      setCandidateLoadError(message);
      Alert.alert("Question split", message);
      return;
    }

    setCandidateLoading(true);
    setCandidateLoadError(null);
    setHasStartedQuestionSelection(true);
    try {
      const response = await generateClassroomQuestionCandidates({
        teacherProfile: profile,
        classId: selectedClass.classId,
        subject: resolvedActivitySubject,
        grade,
        level: Math.max(1, Number(level) || 1),
        difficulty,
        focusMode,
        topicId: focusMode === "topic" ? requestTopicIds[0] : undefined,
        topicLabel: focusMode === "topic" ? requestTopicLabels.join(", ") : undefined,
        topicIds: focusMode === "topic" ? requestTopicIds : undefined,
        topicLabels: focusMode === "topic" ? requestTopicLabels : undefined,
        questionCount: desiredQuestionCount,
        batchCount: Math.min(6, remainingQuestionsOfNextType),
        assessmentFormat,
        candidateType: nextCandidateType,
        referenceMaterial: referenceMaterials.find((reference) => reference.id === activeReferenceMaterialId),
      });
      if (!Array.isArray(response.questions) || response.questions.length === 0) {
        throw new Error(t(language, "unableLoadCandidateQuestions"));
      }

      setCandidateQuestions((current) => [
        ...current,
        ...response.questions.map((question, index) => ({
          ...question,
          id: `${question.id}-${Date.now()}-${current.length + index}`,
          referenceMaterialId: activeReferenceMaterialId ?? undefined,
        })),
      ]);
    } catch (error) {
      const message = error instanceof Error ? error.message : t(language, "unableLoadCandidateQuestions");
      setCandidateLoadError(message);
      setHasStartedQuestionSelection(false);
      Alert.alert(t(language, "questionSelectionTitle"), message);
    } finally {
      setCandidateLoading(false);
    }
  };

  const acceptCandidate = (question: Question) => {
    const isWritten = question.type === "written";
    if (
      (isWritten && acceptedWrittenQuestionCount >= desiredWrittenQuestionCount) ||
      (!isWritten && acceptedObjectiveQuestionCount >= desiredObjectiveQuestionCount)
    ) {
      Alert.alert(
        "Question split reached",
        `The selected number of ${isWritten ? "written" : "objective"} questions has already been accepted.`
      );
      return;
    }
    const rawPoints = questionPointsDrafts[question.id] ?? String(question.points ?? 1);
    const points = Number(rawPoints);
    if (!rawPoints.trim() || !Number.isFinite(points) || points < 1 || points > 100) {
      Alert.alert("Question marks", "Enter a mark between 1 and 100 before accepting this question.");
      return;
    }
    const acceptedQuestion = { ...question, points: Math.round(points * 100) / 100 };
    setAcceptedQuestions((current) => {
      if (current.some((entry) => entry.id === question.id) || current.length >= desiredQuestionCount) {
        return current;
      }

      return [...current, acceptedQuestion];
    });
    setQuestionPointsDrafts((current) => ({ ...current, [question.id]: String(acceptedQuestion.points) }));
    setCandidateQuestions((current) => current.filter((entry) => entry.id !== question.id));
    setIsReviewingQuestions(false);
  };

  const skipCandidate = () => {
    if (currentCandidateQuestion) {
      setQuestionPointsDrafts((current) => {
        const next = { ...current };
        delete next[currentCandidateQuestion.id];
        return next;
      });
    }
    setCandidateQuestions((current) => currentCandidateQuestion
      ? current.filter((question) => question.id !== currentCandidateQuestion.id)
      : current.slice(1));
  };

  const removeAcceptedQuestion = (questionId: string) => {
    setAcceptedQuestions((current) => current.filter((entry) => entry.id !== questionId));
    setQuestionPointsDrafts((current) => {
      const next = { ...current };
      delete next[questionId];
      return next;
    });
    setIsReviewingQuestions(false);
    setReviewPage(0);
  };

  const chooseReferenceImage = async () => {
    try {
      const result = await DocumentPicker.getDocumentAsync({
        type: ["image/png", "image/jpeg", "image/webp"],
        copyToCacheDirectory: true,
      });
      if (result.canceled) return;
      const asset = result.assets[0];
      if ((asset.size ?? 0) > 750_000) {
        Alert.alert("Image too large", "Choose a PNG, JPEG or WebP image no larger than 750 KB.");
        return;
      }
      const mimeType = asset.mimeType === "image/png" || asset.mimeType === "image/webp" ? asset.mimeType : "image/jpeg";
      const dataBase64 = Platform.OS === "web" && asset.file
        ? await new Promise<string>((resolve, reject) => {
            const reader = new FileReader();
            reader.onerror = () => reject(new Error("The selected image could not be read."));
            reader.onload = () => resolve(String(reader.result ?? "").split(",")[1] ?? "");
            reader.readAsDataURL(asset.file!);
          })
        : await FileSystem.readAsStringAsync(asset.uri, { encoding: FileSystem.EncodingType.Base64 });
      setReferenceImage({ name: asset.name, mimeType, dataBase64, altText: referenceTitle.trim() || "Classroom reference diagram" });
    } catch (error) {
      Alert.alert("Unable to add reference image", error instanceof Error ? error.message : "Please choose the image again.");
    }
  };

  const importReferenceDocument = async () => {
    setImportingReferenceDocument(true);
    try {
      const result = await DocumentPicker.getDocumentAsync({
        type: ["application/vnd.openxmlformats-officedocument.wordprocessingml.document", "text/plain"],
        copyToCacheDirectory: true,
      });
      if (result.canceled) return;
      const asset = result.assets[0];
      if ((asset.size ?? 0) > 6_000_000) throw new Error("Choose a Word or text file no larger than 6 MB.");
      const isDocx = asset.name.toLowerCase().endsWith(".docx") || asset.mimeType === "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
      const content = isDocx
        ? await extractDocxText(Platform.OS === "web" && asset.file
            ? await new Promise<string>((resolve, reject) => {
                const reader = new FileReader();
                reader.onerror = () => reject(new Error("The selected Word document could not be read."));
                reader.onload = () => resolve(String(reader.result ?? "").split(",")[1] ?? "");
                reader.readAsDataURL(asset.file!);
              })
            : await FileSystem.readAsStringAsync(asset.uri, { encoding: FileSystem.EncodingType.Base64 }))
        : Platform.OS === "web" && asset.file
          ? await asset.file.text()
          : await FileSystem.readAsStringAsync(asset.uri);
      setReferenceContent(content.slice(0, 50_000));
      if (!referenceTitle.trim()) setReferenceTitle(asset.name.replace(/\.(docx|txt)$/i, ""));
    } catch (error) {
      Alert.alert("Unable to import reference", error instanceof Error ? error.message : "Please check the document and try again.");
    } finally {
      setImportingReferenceDocument(false);
    }
  };

  const addReferenceMaterial = () => {
    const title = referenceTitle.trim();
    const content = referenceContent.trim();
    if (!title) {
      Alert.alert("Reference material", "Enter a title for the passage, diagram or other reference.");
      return;
    }
    if (!content && !referenceImage) {
      Alert.alert("Reference material", "Paste or import text, or upload an image.");
      return;
    }
    const id = `reference-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const next: ClassroomReferenceMaterial = {
      id,
      title,
      instructions: referenceInstructions.trim() || undefined,
      type: content && referenceImage ? "mixed" : referenceImage ? "image" : "text",
      content: content || undefined,
      image: referenceImage,
    };
    setReferenceMaterials((current) => [...current, next]);
    setActiveReferenceMaterialId(id);
    setReferenceTitle("");
    setReferenceInstructions("");
    setReferenceContent("");
    setReferenceImage(undefined);
    setShowReferenceForm(false);
  };

  const removeReferenceMaterial = (referenceId: string) => {
    const linkedCount = acceptedQuestions.filter((question) => question.referenceMaterialId === referenceId).length;
    const remove = () => {
      setReferenceMaterials((current) => current.filter((reference) => reference.id !== referenceId));
      setAcceptedQuestions((current) => current.map((question) => question.referenceMaterialId === referenceId ? { ...question, referenceMaterialId: undefined } : question));
      if (activeReferenceMaterialId === referenceId) setActiveReferenceMaterialId(null);
    };
    if (linkedCount === 0) {
      remove();
      return;
    }
    Alert.alert("Remove reference material?", `${linkedCount} linked question${linkedCount === 1 ? "" : "s"} will be unlinked.`, [
      { text: "Cancel", style: "cancel" },
      { text: "Remove", style: "destructive", onPress: remove },
    ]);
  };

  const chooseCustomQuestionImage = async () => {
    try {
      const result = await DocumentPicker.getDocumentAsync({
        type: ["image/png", "image/jpeg", "image/webp"],
        copyToCacheDirectory: true,
      });
      if (result.canceled) return;
      const asset = result.assets[0];
      if ((asset.size ?? 0) > 750_000) {
        Alert.alert("Image too large", "Choose a PNG, JPEG or WebP image no larger than 750 KB.");
        return;
      }
      const mimeType = asset.mimeType === "image/png" || asset.mimeType === "image/webp" ? asset.mimeType : "image/jpeg";
      const dataBase64 = Platform.OS === "web" && asset.file
        ? await new Promise<string>((resolve, reject) => {
            const reader = new FileReader();
            reader.onerror = () => reject(new Error("The selected image could not be read."));
            reader.onload = () => resolve(String(reader.result ?? "").split(",")[1] ?? "");
            reader.readAsDataURL(asset.file!);
          })
        : await FileSystem.readAsStringAsync(asset.uri, { encoding: FileSystem.EncodingType.Base64 });
      setCustomQuestionImage({ name: asset.name, mimeType, dataBase64, altText: customQuestionPrompt.trim() || "Question illustration" });
    } catch (error) {
      Alert.alert("Unable to add image", error instanceof Error ? error.message : "Please choose the image again.");
    }
  };

  const importQuestionDocument = async () => {
    setImportingQuestionDocument(true);
    try {
      const result = await DocumentPicker.getDocumentAsync({
        type: ["application/vnd.openxmlformats-officedocument.wordprocessingml.document", "text/plain"],
        copyToCacheDirectory: true,
      });
      if (result.canceled) return;
      const asset = result.assets[0];
      if ((asset.size ?? 0) > 6_000_000) throw new Error("Choose a Word or text file no larger than 6 MB.");
      const isDocx = asset.name.toLowerCase().endsWith(".docx") || asset.mimeType === "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
      const parsed = isDocx
        ? await parseDocxQuestions(Platform.OS === "web" && asset.file
          ? await new Promise<string>((resolve, reject) => {
              const reader = new FileReader();
              reader.onerror = () => reject(new Error("The selected Word document could not be read."));
              reader.onload = () => resolve(String(reader.result ?? "").split(",")[1] ?? "");
              reader.readAsDataURL(asset.file!);
            })
          : await FileSystem.readAsStringAsync(asset.uri, { encoding: FileSystem.EncodingType.Base64 }))
        : parsePlainTextQuestions(Platform.OS === "web" && asset.file ? await asset.file.text() : await FileSystem.readAsStringAsync(asset.uri));
      const remaining = Math.max(0, desiredQuestionCount - acceptedQuestions.length);
      const accepted = parsed.questions.slice(0, remaining);
      if (!accepted.length) throw new Error(`No complete questions were found. Use numbered questions, A-D options and an Answer: line. Written questions also need Type: Written and Marking guide:. ${parsed.rejected.join(" ")}`);
      setAcceptedQuestions((current) => [...current, ...accepted]);
      const combined = [...acceptedQuestions, ...accepted];
      const hasWritten = combined.some((question) => question.type === "written");
      const hasObjective = combined.some((question) => question.type !== "written");
      setAssessmentFormat(hasWritten && hasObjective ? "mixed" : hasWritten ? "written" : "objective");
      const importedObjectiveCount = combined.filter((question) => question.type !== "written").length;
      const importedWrittenCount = combined.filter((question) => question.type === "written").length;
      if (hasWritten && hasObjective) {
        const objectiveTarget = Math.min(
          desiredQuestionCount - importedWrittenCount,
          Math.max(importedObjectiveCount, Math.ceil(desiredQuestionCount / 2))
        );
        setObjectiveQuestionCount(String(objectiveTarget));
        setWrittenQuestionCount(String(desiredQuestionCount - objectiveTarget));
      } else {
        setObjectiveQuestionCount(String(importedObjectiveCount));
        setWrittenQuestionCount(String(importedWrittenCount));
      }
      setIsReviewingQuestions(true);
      setReviewPage(0);
      const ignored = Math.max(0, parsed.questions.length - accepted.length);
      Alert.alert("Questions imported", `${accepted.length} question(s) were added to the review queue.${ignored ? ` ${ignored} complete question(s) exceeded the selected question count and were not added.` : ""}${parsed.rejected.length ? ` ${parsed.rejected.length} incomplete question(s) need manual correction.` : ""}`);
    } catch (error) {
      Alert.alert("Unable to import questions", error instanceof Error ? error.message : "Please check the document and try again.");
    } finally {
      setImportingQuestionDocument(false);
    }
  };

  const addCustomQuestion = () => {
    if (!customQuestionPrompt.trim()) {
      Alert.alert(t(language, "customQuestionTitle"), t(language, "enterQuestionPrompt"));
      return;
    }

    if (customQuestionType === "objective" && customQuestionOptions.some((option) => !option.trim())) {
      Alert.alert(t(language, "customQuestionTitle"), t(language, "fillAllFourAnswerOptions"));
      return;
    }

    if (customQuestionType === "objective" && customQuestionAnswerIndex === null) {
      Alert.alert(t(language, "customQuestionTitle"), t(language, "chooseCorrectAnswer"));
      return;
    }

    const answer = customQuestionType === "objective" && customQuestionAnswerIndex !== null
      ? customQuestionOptions[customQuestionAnswerIndex]?.trim()
      : "";
    if (customQuestionType === "objective" && !answer) {
      Alert.alert(t(language, "customQuestionTitle"), t(language, "markedCorrectOptionEmpty"));
      return;
    }

    if (acceptedQuestions.length >= desiredQuestionCount) {
      Alert.alert(t(language, "customQuestionTitle"), t(language, "questionCountAlreadyComplete"));
      return;
    }

    if (assessmentFormat === "mixed" && !mixedQuestionCountsValid) {
      Alert.alert("Question split", `Objective and written question counts must both be at least 1 and add up to ${desiredQuestionCount}.`);
      return;
    }

    if (
      (customQuestionType === "written" && acceptedWrittenQuestionCount >= desiredWrittenQuestionCount) ||
      (customQuestionType === "objective" && acceptedObjectiveQuestionCount >= desiredObjectiveQuestionCount)
    ) {
      Alert.alert(
        "Question split reached",
        `The selected number of ${customQuestionType} questions has already been added.`
      );
      return;
    }

    if (customQuestionType === "written" && !customQuestionMarkingGuide.trim()) {
      Alert.alert("Written marking guide", "Add a marking guide before saving this written question.");
      return;
    }

    const customPoints = Number(customQuestionPoints);
    if (!customQuestionPoints.trim() || !Number.isFinite(customPoints) || customPoints < 1 || customPoints > 100) {
      Alert.alert("Question marks", "Enter a mark between 1 and 100 for this question.");
      return;
    }

    const customQuestion: Question = {
      id: `custom-${Date.now()}-${acceptedQuestions.length + 1}`,
      prompt: customQuestionPrompt.trim(),
      type: customQuestionType,
      points: Math.round(customPoints * 100) / 100,
      image: customQuestionImage,
      referenceMaterialId: activeReferenceMaterialId ?? undefined,
      options: customQuestionType === "objective" ? customQuestionOptions.map((option) => option.trim()) : [],
      answer: customQuestionType === "objective" ? answer : "",
      explanation: customQuestionType === "objective" ? customQuestionExplanation.trim() || t(language, "teacherAuthoredQuestion") : "",
      markingGuide: customQuestionType === "written" ? customQuestionMarkingGuide.trim() : undefined,
      maxWords: customQuestionType === "written" ? Math.max(20, Math.min(5000, Number(customQuestionMaxWords) || 500)) : undefined,
    };

    setAcceptedQuestions((current) => [...current, customQuestion]);
    setCustomQuestionPrompt("");
    setCustomQuestionOptions(["", "", "", ""]);
    setCustomQuestionAnswerIndex(null);
    setCustomQuestionExplanation("");
    setCustomQuestionPoints("1");
    setCustomQuestionMarkingGuide("");
    setCustomQuestionMaxWords("500");
    setCustomQuestionImage(undefined);
    setShowCustomQuestionForm(false);
  };

  const publishAssignment = async () => {
    const publishTitle = t(language, "publishAssignmentTitle");
    const reportPublishError = (message: string, title = publishTitle) => {
      setActivityPublishError(message);
      Alert.alert(title, message);
    };

    setActivityPublishError(null);

    if (!profile) {
      reportPublishError("Your teacher profile could not be loaded. Return to Home, select your teacher profile, and try again.");
      return;
    }

    if (!selectedClass) {
      reportPublishError("Select a class before publishing this activity.");
      return;
    }

    if (!resolvedActivitySubject) {
      reportPublishError(
        useCustomSubject
          ? "Enter the custom subject or course name before publishing."
          : "Select a subject before publishing this activity."
      );
      return;
    }

    if (assessmentFormat === "mixed" && !mixedQuestionCountsValid) {
      reportPublishError(
        `Objective and written question counts must both be at least 1 and add up to ${desiredQuestionCount}.`,
        "Question split"
      );
      return;
    }

    if (acceptedQuestions.length < desiredQuestionCount) {
      reportPublishError(
        `${t(language, "acceptQuestionsBeforePublishing", { count: desiredQuestionCount })} ${acceptedQuestions.length} accepted so far.`
      );
      return;
    }


    const invalidMarksQuestion = acceptedQuestions.find((question) => {
      const rawValue = questionPointsDrafts[question.id] ?? String(question.points ?? 1);
      const value = Number(rawValue);
      return !rawValue.trim() || !Number.isFinite(value) || value < 1 || value > 100;
    });
    if (invalidMarksQuestion) {
      const questionNumber = acceptedQuestions.findIndex((question) => question.id === invalidMarksQuestion.id) + 1;
      reportPublishError(`Question ${questionNumber} needs a valid mark between 1 and 100.`, "Question marks");
      return;
    }
    const questionsForPublishing = acceptedQuestions.map((question) => ({
      ...question,
      points: Math.round(Number(questionPointsDrafts[question.id] ?? question.points ?? 1) * 100) / 100,
    }));

    const hasWrittenQuestions = acceptedWrittenQuestionCount > 0;
    const hasObjectiveQuestions = acceptedObjectiveQuestionCount > 0;
    if (assessmentFormat === "mixed" && (
      acceptedObjectiveQuestionCount !== desiredObjectiveQuestionCount ||
      acceptedWrittenQuestionCount !== desiredWrittenQuestionCount
    )) {
      reportPublishError(
        `Add exactly ${desiredObjectiveQuestionCount} objective and ${desiredWrittenQuestionCount} written questions before publishing. You currently have ${acceptedObjectiveQuestionCount} objective and ${acceptedWrittenQuestionCount} written.`,
        "Question split"
      );
      return;
    }
    if ((assessmentFormat === "written" && hasObjectiveQuestions) || (assessmentFormat === "objective" && hasWrittenQuestions)) {
      reportPublishError(
        `Make every selected question ${assessmentFormat === "written" ? "written" : "objective"} to match the assessment format.`,
        "Assessment format"
      );
      return;
    }

    const unlinkedReference = referenceMaterials.find(
      (reference) => !questionsForPublishing.some((question) => question.referenceMaterialId === reference.id)
    );
    if (unlinkedReference) {
      reportPublishError(
        `Link the reference material “${unlinkedReference.title}” to at least one question, or remove it before publishing.`,
        "Reference material"
      );
      return;
    }

    if (!assignmentTitle.trim()) {
      reportPublishError("Enter an activity title before publishing.");
      return;
    }

    const topicSelection = resolveActivityTopicSelection(publishTitle, setActivityPublishError);
    if (!topicSelection) return;
    const requestTopicIds = topicSelection.topicIds;
    const requestTopicLabels = topicSelection.topicLabels;

    const parsedStartAt = isTimedActivity(activityType) ? parseDateTimeInput(startDate, startTime) : null;
    const parsedEndAt = isTimedActivity(activityType) ? computedTestEndAt : null;
    const parsedDeadline = activityType === "assignment" ? parseDateTimeInput(deadlineDate, deadlineTime) : null;
    const parsedPackageExpiry = deliveryMode === "online" ? null : parseDateTimeInput(packageExpiryDate, packageExpiryTime);

    if (isTimedActivity(activityType) && !parsedStartAt) {
      reportPublishError(
        !startDate
          ? "Select the test or exam start date before publishing."
          : !startTime
            ? "Select the test or exam start time before publishing."
            : t(language, "enterValidTestStart"),
        t(language, "publishTestTitle")
      );
      return;
    }

    if (isTimedActivity(activityType) && parsedStartAt && parsedStartAt <= Date.now()) {
      reportPublishError("Test start time must be in the future.", t(language, "publishTestTitle"));
      return;
    }

    if (isTimedActivity(activityType) && !parsedEndAt) {
      reportPublishError(t(language, "enterValidDurationSeconds"), t(language, "publishTestTitle"));
      return;
    }

    if (isTimedActivity(activityType) && parsedStartAt && parsedEndAt && parsedEndAt <= parsedStartAt) {
      reportPublishError(t(language, "endTimeLaterThanStart"), t(language, "publishTestTitle"));
      return;
    }

    if (isTimedActivity(activityType) && parsedStartAt && parsedEndAt) {
      const startDateValue = formatLocalDateValue(new Date(parsedStartAt));
      const endDateValue = formatLocalDateValue(new Date(parsedEndAt));
      if (startDateValue !== endDateValue) {
        reportPublishError(t(language, "testEndSameDay"), t(language, "publishTestTitle"));
        return;
      }
    }

    if (deliveryMode !== "online" && (!parsedPackageExpiry || (parsedEndAt && parsedPackageExpiry < parsedEndAt))) {
      reportPublishError(
        !packageExpiryDate
          ? "Select the offline package expiry date before publishing."
          : !packageExpiryTime
            ? "Select the offline package expiry time before publishing."
            : "Choose a package expiry date and time that is after the examination closes.",
        "Offline deployment"
      );
      return;
    }

    if (activityType === "assignment" && !parsedDeadline) {
      reportPublishError(
        !deadlineDate
          ? "Select the assignment deadline date before publishing."
          : !deadlineTime
            ? "Select the assignment deadline time before publishing."
            : t(language, "enterValidDeadline")
      );
      return;
    }

    if (activityType === "assignment" && parsedDeadline && parsedDeadline <= Date.now()) {
      reportPublishError(t(language, "deadlineMustBeFuture"));
      return;
    }

    setPublishingAssignment(true);
    try {
      const payload = {
        teacherProfile: profile,
        classId: selectedClass.classId,
        type: activityType,
        title: assignmentTitle.trim(),
        subject: resolvedActivitySubject,
        usesCustomSubject: useCustomSubject,
        usesCustomTopic: Boolean(isUsingCustomTopic && customTopicLabel.trim()),
        grade,
        level: Math.max(1, Number(level) || 1),
        difficulty,
        focusMode,
        topicId: focusMode === "topic" ? requestTopicIds[0] : undefined,
        topicLabel: focusMode === "topic" ? requestTopicLabels.join(", ") : undefined,
        topicIds: focusMode === "topic" ? requestTopicIds : undefined,
        topicLabels: focusMode === "topic" ? requestTopicLabels : undefined,
        customTopicLabel:
          focusMode === "topic" && isUsingCustomTopic && customTopicLabel.trim()
            ? parseCustomTopicLabels(customTopicLabel).join(", ")
            : undefined,
        customTopicLabels:
          focusMode === "topic" && isUsingCustomTopic
            ? parseCustomTopicLabels(customTopicLabel)
            : undefined,
        durationMinutes:
          isTimedActivity(activityType)
            ? Math.max(1, computedTestDurationMinutes)
            : Math.max(5, Math.ceil(((parsedDeadline ?? Date.now()) - Date.now()) / 60000)),
        availabilityHours: 24,
        startAt: parsedStartAt ?? undefined,
        endAt:
          isTimedActivity(activityType)
            ? parsedEndAt ?? undefined
            : parsedDeadline ?? undefined,
        resultVisibility,
        questionOrderMode,
        assessmentMode: isTimedActivity(activityType) ? assessmentMode : "standard",
        assessmentFormat,
        attemptsAllowed: Math.max(1, Number(attemptsAllowed) || 1),
        navigationMode,
        exitPolicy,
        randomizeOptions,
        autoSubmit: true,
        passMark: Math.max(0, Math.min(100, Number(passMark) || 0)),
        instructions: cbtInstructions.trim() || undefined,
        deliveryMode,
        offlineConfiguration: deliveryMode === "online" ? undefined : {
          deploymentFormat,
          responseMode: offlineResponseMode,
          packageExpiresAt: parsedPackageExpiry!,
          maxDevices: Math.max(1, Math.min(5000, Number(offlineMaxDevices) || 1)),
          allowLocalResponseExport: deliveryMode === "offline_standalone" && allowLocalResponseExport,
          includeTeacherPackage,
          showQuestionPoints: showOfflineQuestionPoints,
        },
        accessCode: cbtAccessCode.trim() || undefined,
        questions: questionsForPublishing.slice(0, desiredQuestionCount),
        referenceMaterials,
        administratorReviewRequired,
      };

      if (editingActivityId) {
        await updateClassroomActivity({
          ...payload,
          activityId: editingActivityId,
        });
      } else {
        await createClassroomAssignment(payload);
      }
      resetActivityBuilder();
      await refreshClassroomData();
      Alert.alert(
        administratorReviewRequired ? "Sent for administrator review" : editingActivityId ? t(language, "activityUpdatedTitle") : activityType === "exam" ? "Exam published" : activityType === "test" ? t(language, "testPublishedTitle") : t(language, "assignmentPublishedTitle"),
        administratorReviewRequired
          ? "The school administrator can now review the questions. Students will not see this activity until it is approved and published."
          :
        editingActivityId
          ? t(language, "activityChangesSaved")
          : isTimedActivity(activityType)
            ? t(language, "testReadyForClass")
            : t(language, "assignmentReadyForClass")
      );
    } catch (error) {
      reportPublishError(error instanceof Error ? error.message : t(language, "unablePublishActivity"));
    } finally {
      setPublishingAssignment(false);
    }
  };

  const duplicateActivity = async (activity: ClassroomActivitySummary) => {
    if (!profile) {
      return;
    }

    setClassActionLoading(true);
    try {
      await duplicateClassroomActivity({
        teacherProfile: profile,
        activityId: activity.activityId,
      });
      await refreshClassroomData();
    } catch (error) {
      Alert.alert(t(language, "classroomTitle"), error instanceof Error ? error.message : t(language, "unableDuplicateActivity"));
    } finally {
      setClassActionLoading(false);
    }
  };

  const publishApprovedActivity = async (activity: ClassroomActivitySummary) => {
    if (!profile) return;
    setClassActionLoading(true);
    try {
      await publishApprovedClassroomActivity({ teacherProfile: profile, activityId: activity.activityId });
      await refreshClassroomData();
      Alert.alert("Activity published", "The administrator-approved activity is now available to the class according to its schedule.");
    } catch (error) {
      Alert.alert("Activity not published", error instanceof Error ? error.message : "Please try again.");
    } finally {
      setClassActionLoading(false);
    }
  };

  const removeActivity = (activity: ClassroomActivitySummary) => {
    if (!profile) return;
    confirmDestructiveAction(
      `Delete ${activity.type}?`,
      `“${activity.title}” and all submitted results for it will be permanently deleted.`,
      () => void (async () => {
        setClassActionLoading(true);
        try {
          await deleteClassroomActivity({ teacherProfile: profile, activityId: activity.activityId });
          if (editingActivityId === activity.activityId) resetActivityBuilder();
          await refreshClassroomData();
        } catch (error) {
          Alert.alert("Could not delete activity", error instanceof Error ? error.message : "Please try again.");
        } finally {
          setClassActionLoading(false);
        }
      })()
    );
  };

  const editActivity = async (activity: ClassroomActivitySummary) => {
    if (!profile) {
      return;
    }

    if (!canEditScheduledActivity(activity)) {
      Alert.alert(t(language, "classroomTitle"), t(language, "testEditLocked"));
      return;
    }

    setClassActionLoading(true);
    try {
      const details = await getClassroomActivityDetails({
        profile,
        activityId: activity.activityId,
      });
      hydratingActivityRef.current = true;
      setSelectedClassId(activity.classId);
      setEditingActivityId(activity.activityId);
      setActivityExpanded(true);
      setActivityDetailsExpanded(true);
      setAssignmentTitle(activity.title);
      setActivityType(activity.type);
      setGrade(activity.grade);
      setLevel(String(activity.level));
      setDifficulty(activity.difficulty);
      setFocusMode(activity.focusMode);
      setQuestionCount(String(activity.questionCount));
      setResultVisibility(activity.resultVisibility);
      setQuestionOrderMode(activity.questionOrderMode);
      setAssessmentMode(activity.assessmentMode ?? "standard");
      setAssessmentFormat(activity.assessmentFormat ?? "objective");
      setObjectiveQuestionCount(String(details.questions.filter((question) => question.type !== "written").length));
      setWrittenQuestionCount(String(details.questions.filter((question) => question.type === "written").length));
      setExitPolicy(activity.exitPolicy ?? "warn_record");
      setAttemptsAllowed(String(activity.attemptsAllowed ?? 1));
      setNavigationMode(activity.navigationMode ?? "free");
      setRandomizeOptions(Boolean(activity.randomizeOptions));
      setPassMark(String(activity.passMark ?? 50));
      setCbtInstructions(activity.instructions ?? "");
      setCbtAccessCode("");
      setDeliveryMode(activity.deliveryMode ?? "online");
      setDeploymentFormat(activity.offlineConfiguration?.deploymentFormat ?? "android");
      setOfflineResponseMode(activity.offlineConfiguration?.responseMode ?? "paper");
      setPackageExpiryDate(activity.offlineConfiguration?.packageExpiresAt ? formatLocalDateValue(new Date(activity.offlineConfiguration.packageExpiresAt)) : "");
      setPackageExpiryTime(activity.offlineConfiguration?.packageExpiresAt ? new Date(activity.offlineConfiguration.packageExpiresAt).toTimeString().slice(0, 5) : "");
      setOfflineMaxDevices(String(activity.offlineConfiguration?.maxDevices ?? 50));
      setIncludeTeacherPackage(activity.offlineConfiguration?.includeTeacherPackage !== false);
      setAllowLocalResponseExport(activity.offlineConfiguration?.allowLocalResponseExport !== false);
      setShowOfflineQuestionPoints(activity.offlineConfiguration?.showQuestionPoints !== false);
      setAdministratorReviewRequired(Boolean(activity.administratorReviewRequired));
      setAdministratorReviewLocked(Boolean(activity.administratorReviewRequired));
      setAcceptedQuestions(details.questions);
      setReferenceMaterials(details.referenceMaterials ?? []);
      setActiveReferenceMaterialId(null);
      setQuestionPointsDrafts(Object.fromEntries(details.questions.map((question) => [question.id, String(question.points ?? 1)])));
      setCandidateQuestions([]);
      setIsReviewingQuestions(false);
      setReviewPage(0);
      setShowCustomQuestionForm(false);
      setHasStartedQuestionSelection(true);
      setOpenPicker(null);
      setCustomQuestionAnswerIndex(null);
      setCustomQuestionPrompt("");
      setCustomQuestionOptions(["", "", "", ""]);
      setCustomQuestionExplanation("");
      setCustomQuestionType("objective");
      setCustomQuestionPoints("1");
      setCustomQuestionMarkingGuide("");
      setCustomQuestionMaxWords("500");
      setCustomQuestionImage(undefined);

      if (activity.usesCustomSubject) {
        setUseCustomSubject(true);
        setUseCustomTopic(false);
        setCustomSubjectName(activity.subjectName);
      } else {
        setUseCustomSubject(false);
        setSubjectId(activity.subjectId);
      }

      if (activity.focusMode === "topic") {
        if (activity.usesCustomTopic) {
          setUseCustomTopic(!activity.usesCustomSubject);
          setTopicIds(activity.topicIds?.length ? activity.topicIds : activity.topicId ? [activity.topicId] : []);
          setCustomTopicLabel(
            activity.customTopicLabels?.length
              ? activity.customTopicLabels.join(", ")
              : activity.customTopicLabel ??
              activity.topicLabels?.[Math.max(0, activity.topicLabels.length - 1)] ??
              activity.topicLabel ??
              ""
          );
        } else {
          setUseCustomTopic(false);
          setTopicIds(activity.topicIds?.length ? activity.topicIds : activity.topicId ? [activity.topicId] : []);
          setCustomTopicLabel("");
        }
      } else {
        setUseCustomTopic(false);
        setTopicIds(activity.topicIds?.length ? activity.topicIds : activity.topicId ? [activity.topicId] : []);
        setCustomTopicLabel("");
      }

      if (isTimedActivity(activity.type)) {
        const start = new Date(activity.startAt);
        setStartDate(formatLocalDateValue(start));
        setStartTime(`${String(start.getHours()).padStart(2, "0")}:${String(start.getMinutes()).padStart(2, "0")}`);
        setDurationSeconds(String(Math.max(1, Math.round((activity.endAt - activity.startAt) / 1000))));
        setDeadlineDate("");
        setDeadlineTime("");
      } else {
        const deadline = new Date(activity.endAt);
        setDeadlineDate(formatLocalDateValue(deadline));
        setDeadlineTime(`${String(deadline.getHours()).padStart(2, "0")}:${String(deadline.getMinutes()).padStart(2, "0")}`);
        setStartDate("");
        setStartTime("");
        setDurationSeconds("600");
      }
    } catch (error) {
      Alert.alert(t(language, "classroomTitle"), error instanceof Error ? error.message : t(language, "unableLoadActivityForEditing"));
    } finally {
      setClassActionLoading(false);
    }
  };

  const openActivity = (activity: ClassroomActivitySummary) => {
    router.push({
      pathname: "/session",
      params: {
        subjectId: activity.subjectId,
        grade: activity.grade,
        level: String(activity.level),
        difficulty: activity.difficulty,
        focusMode: activity.focusMode,
        topicId: activity.topicId,
        mode: "quiz",
        autoStart: "1",
        classroomActivityId: activity.activityId,
        cbtAccessCode: activityAccessCodes[activity.activityId]?.trim() || undefined,
      },
    });
  };

  const openActivityDashboard = (activity: ClassroomActivitySummary) => {
    router.push({
      pathname: "/classroom-activity",
      params: {
        activityId: activity.activityId,
      },
    });
  };

  const openStudentResult = (activity: ClassroomActivitySummary) => {
    router.push({
      pathname: "/classroom-result" as never,
      params: {
        activityId: activity.activityId,
      },
    } as never);
  };

  if (loading) {
    return (
      <AppBackground>
        <View style={styles.centerCard}>
          <Text style={styles.centerTitle}>{t(language, "loadingClassroom")}</Text>
        </View>
      </AppBackground>
    );
  }

  if (premiumBlocked) {
    return (
      <AppBackground>
        <PremiumFeatureDialog
          visible
          title={t(language, "classroomTitle")}
          message={t(language, "classroomProRequired")}
          upgradeLabel={t(language, "upgradeToPro")}
          cancelLabel={t(language, "cancel")}
          onClose={() => router.replace("/")}
          onUpgrade={() => router.replace({ pathname: "/subscription", params: { source: "classroom" } } as never)}
        />
      </AppBackground>
    );
  }

  if (!profile) {
    return (
      <AppBackground>
        <View style={styles.centerCard}>
          <Text style={styles.centerTitle}>{t(language, "chooseProfileBeforeClassroom")}</Text>
          <PrimaryButton label="Go Home" onPress={() => router.replace("/")} />
        </View>
      </AppBackground>
    );
  }
  return (
    <AppBackground>
      <BackIconButton fallbackHref="/" />
      <View style={styles.heroCard}>
        <Text style={styles.heroTitle}>{t(language, "classroomTitle")}</Text>
        <View style={styles.identityRow}>
          <View style={styles.identityChip}>
            <Text style={styles.identityLabel}>{t(language, "roleLabel")}</Text>
            <Text style={styles.identityValue}>{profile.role === "teacher" ? t(language, "teacherRole") : t(language, "studentRole")}</Text>
          </View>
          <Pressable style={styles.identityChip} onPress={copyQuiksId}>
            <Text style={styles.identityLabel}>{t(language, "quiksIdLabel")}</Text>
            <Text style={styles.identityValue}>{profile.quiksId}</Text>
            <Text style={styles.identityCopyHint}>Tap to copy</Text>
          </Pressable>
        </View>
      </View>
      <PrimaryButton label="Open Quiks Exam Player" variant="secondary" onPress={() => router.push("/offline-exam" as never)}/>

      <ScrollView contentContainerStyle={styles.scrollContent}>
        {profile.role === "teacher" ? (
          <View style={styles.createClassPrerequisite}>
            <View style={styles.createClassRow}>
              <TextInput value={newClassName} onChangeText={setNewClassName} placeholder={t(language, "className")} placeholderTextColor="#8092A7" style={[styles.input, styles.createClassInput]} />
              <PrimaryButton label={t(language, "createClassAction")} onPress={createClass} loading={saving} style={styles.createClassButton} />
            </View>
            {profile.schoolId && <View>
              <Text style={styles.classMeta}>Open a class assigned by your school administrator</Text>
              <TextInput accessibilityLabel="Assigned teacher class code" value={schoolTeacherCode} onChangeText={setSchoolTeacherCode} placeholder="Teacher code from school administrator" autoCapitalize="characters" style={styles.input}/>
              <PrimaryButton label="Open school class" onPress={() => void openSchoolClass("claim")} loading={saving}/>
              {selectedClass?.codePolicy === "teacher_generated" && !selectedClass.classCode && <PrimaryButton label="Generate student join code" onPress={() => void openSchoolClass("student-code")} loading={saving}/>}
              {schoolClassMessage ? <Text accessibilityLiveRegion="polite" style={styles.classMeta}>{schoolClassMessage}</Text> : null}
              <Text style={styles.classMeta}>Classes created with this school profile are also available to your school administrator.</Text>
            </View>}
          </View>
        ) : null}
        <View style={styles.classroomTabs}>
          {([
            ["activities", "Class Activities", "assignment"],
            ["notes", "Lesson Notes", "menu-book"],
            ["chat", "Class Chat", "chat"],
          ] as const).map(([page, label, icon]) => (
            <Pressable key={page} onPress={() => setClassroomPage(page)} style={[styles.classroomTab, classroomPage === page ? styles.classroomTabActive : null]}>
              <MaterialIcons name={icon} size={19} color={classroomPage === page ? "#FFFFFF" : palette.navy} />
              <Text style={[styles.classroomTabText, classroomPage === page ? styles.classroomTabTextActive : null]}>{label}</Text>
            </Pressable>
          ))}
        </View>
        {classroomPage === "activities" ? (
          <>
        {profile.role === "teacher" ? (
          <>
            <View style={styles.card}>
              <Pressable style={styles.sectionToggle} onPress={() => setManagementExpanded((current) => !current)}>
                <Text style={styles.cardTitle}>{t(language, "classManagement")}</Text>
                <Text style={styles.sectionToggleIcon}>{managementExpanded ? "-" : "+"}</Text>
              </Pressable>
              {managementExpanded ? (
                <>
                  <Text style={styles.sectionLabel}>{t(language, "yourClasses")}</Text>
                  {classes.length === 0 ? (
                    classroomLoadError ? (
                      <View style={styles.loadErrorCard}>
                        <Text style={styles.helperText}>{t(language, "classroomLoadFailed")}</Text>
                        <Text style={styles.classroomErrorText}>{classroomLoadError}</Text>
                        <PrimaryButton label={t(language, "retryLoading")} onPress={loadData} compact />
                      </View>
                    ) : (
                      <Text style={styles.helperText}>{t(language, "noClassesYet")}</Text>
                    )
                  ) : (
                    classes.map((entry) => (
                      <Pressable
                        key={entry.classId}
                        onPress={() => setSelectedClassId(entry.classId)}
                        style={[styles.classCard, entry.classId === selectedClass?.classId ? styles.classCardActive : null]}
                      >
                        <Text style={styles.classTitle}>{entry.className}</Text>
                        <View style={styles.codeRow}>
                          <Text style={styles.classMeta}>{t(language, "classCode")}: {entry.classCode || "Not generated yet"}</Text>
                          <Pressable onPress={() => copyClassCode(entry.classCode)} style={styles.copyButton}>
                            <MaterialIcons name="content-copy" size={16} color={palette.navy} />
                          </Pressable>
                        </View>
                        <Text style={styles.classMeta}>{t(language, "membersLabel")}: {entry.memberCount}</Text>
                        <PrimaryButton label="Delete class" variant="ghost" onPress={() => removeClass(entry)} compact disabled={classActionLoading} />
                      </Pressable>
                    ))
                  )}

                  {selectedClass ? (
                    <>
                      <Text style={styles.sectionLabel}>{t(language, "roster")}</Text>
                      {activeMembers.length === 0 ? (
                        <Text style={styles.helperText}>{t(language, "noMembers")}</Text>
                      ) : (
                        activeMembers.map((membership) => (
                          <View key={membership.membershipId} style={styles.memberRow}>
                            <View style={styles.memberMeta}>
                              <Text style={styles.requestTitle}>{membership.name}</Text>
                              <Text style={styles.classMeta}>
                                {membership.role === "teacher" ? t(language, "teacherLabel") : membership.quiksId}
                              </Text>
                            </View>
                            {membership.role === "student" ? (
                              <PrimaryButton
                                label={t(language, "remove")}
                                variant="secondary"
                                onPress={() => removeMember(membership)}
                                style={styles.memberAction}
                              />
                            ) : null}
                          </View>
                        ))
                      )}

                      <Text style={styles.sectionLabel}>{t(language, "inviteStudentById")}</Text>
                      <TextInput
                        value={inviteStudentId}
                        onChangeText={setInviteStudentId}
                        placeholder={t(language, "studentQuiksId")}
                        placeholderTextColor="#8092A7"
                        style={styles.input}
                      />
                      <PrimaryButton label={t(language, "sendInvite")} onPress={inviteStudent} loading={saving} />
                      <PrimaryButton
                        label={t(language, "inviteStudentsByLink")}
                        variant="secondary"
                        onPress={() => selectedClass.classCode ? setShowInviteLinkOptions(true) : setSchoolClassMessage("Generate the student join code before sharing invitations.")}
                      />
                    </>
                  ) : null}
                </>
              ) : null}
            </View>

            {selectedClass ? (
              <>
                <View style={styles.card}>
                  <Text style={styles.cardTitle}>{t(language, "pendingStudentRequests")}</Text>
                  {pendingTeacherApprovals.length === 0 ? (
                    <Text style={styles.helperText}>{t(language, "noRequests")}</Text>
                  ) : (
                    pendingTeacherApprovals.map((membership) => (
                      <View key={membership.membershipId} style={styles.requestCard}>
                        <Text style={styles.requestTitle}>{membership.name}</Text>
                        <Text style={styles.classMeta}>{membership.quiksId}</Text>
                        <View style={styles.inlineActions}>
                          <PrimaryButton
                            label={t(language, "approve")}
                            onPress={() => respondToMembership(selectedClass, membership, "approve")}
                            style={styles.inlineButton}
                          />
                          <PrimaryButton
                            label={t(language, "reject")}
                            variant="secondary"
                            onPress={() => respondToMembership(selectedClass, membership, "reject")}
                            style={styles.inlineButton}
                          />
                        </View>
                      </View>
                    ))
                  )}
                </View>

                <ClassroomExternalResults
                  profile={profile}
                  classroom={selectedClass}
                  members={activeMembers}
                  onSaved={refreshClassroomData}
                />

                <View style={styles.card}>
                  <Pressable style={styles.sectionToggle} onPress={() => setActivityExpanded((current) => !current)}>
                    <Text style={styles.cardTitle}>{t(language, "createActivity")}</Text>
                    <Text style={styles.sectionToggleIcon}>{activityExpanded ? "-" : "+"}</Text>
                  </Pressable>
                  {activityExpanded ? (
                    <>
                  <Text style={styles.helperText}>
                    Selected class: {selectedClass.className}. Create tests, assignments and exams inside this class.
                  </Text>
                  <Text style={styles.sectionLabel}>{t(language, "activityType")}</Text>
                  <View style={styles.inlineActions}>
                    <PrimaryButton label={t(language, "assignmentType")} onPress={() => setActivityType("assignment")} variant={activityType === "assignment" ? "primary" : "secondary"} style={styles.inlineButton} />
                    <PrimaryButton label={t(language, "testType")} onPress={() => setActivityType("test")} variant={activityType === "test" ? "primary" : "secondary"} style={styles.inlineButton} />
                    <PrimaryButton label="Exam" onPress={() => setActivityType("exam")} variant={activityType === "exam" ? "primary" : "secondary"} style={styles.inlineButton} />
                  </View>

                  <TextInput value={assignmentTitle} onChangeText={setAssignmentTitle} placeholder={activityType === "exam" ? "Exam title" : activityType === "test" ? t(language, "testTitle") : t(language, "assignmentTitle")} placeholderTextColor="#8092A7" style={styles.input} />

                  <Text style={styles.sectionLabel}>{t(language, "formLabel")}</Text>
                  <View style={styles.inlineActions}>
                    <PrimaryButton
                      label={t(language, "preset")}
                      onPress={() => {
                        setUseCustomSubject(false);
                        setUseCustomTopic(false);
                      }}
                      variant={useCustomSubject ? "secondary" : "primary"}
                      style={styles.inlineButton}
                    />
                    <PrimaryButton
                      label={t(language, "custom")}
                      onPress={() => {
                        setUseCustomSubject(true);
                        setUseCustomTopic(false);
                      }}
                      variant={useCustomSubject ? "primary" : "secondary"}
                      style={styles.inlineButton}
                    />
                  </View>

                  <Text style={styles.sectionLabel}>{t(language, "subjectLabel")}</Text>
                  {useCustomSubject ? (
                    <TextInput value={customSubjectName} onChangeText={setCustomSubjectName} placeholder="Custom subject or course" placeholderTextColor="#8092A7" style={styles.input} />
                  ) : (
                    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
                      {localizedSubjects.map((entry) => (
                        <Pressable
                          key={entry.id}
                          onPress={() => {
                            setSubjectId(entry.id);
                            setTopicIds(entry.topics[0]?.id ? [entry.topics[0].id] : []);
                          }}
                          style={[styles.choiceChip, entry.id === selectedSubject?.id ? styles.choiceChipActive : null]}
                        >
                          <Text style={[styles.choiceChipText, entry.id === selectedSubject?.id ? styles.choiceChipTextActive : null]}>{entry.name}</Text>
                        </Pressable>
                      ))}
                    </ScrollView>
                  )}

                  <Text style={styles.sectionLabel}>{profile.schoolId ? profile.schoolClassNaming?.label ?? t(language, "grade") : t(language, "grade")}</Text>
                  <Pressable accessibilityRole="button" accessibilityLabel="Select activity grade" style={styles.dropdownTrigger} onPress={() => setActivityGradePickerOpen(true)}><Text style={styles.dropdownValue}>{grade}</Text><MaterialIcons name="keyboard-arrow-down" size={24} color={palette.navy}/></Pressable>

                  <Text style={styles.sectionLabel}>Question focus</Text>
                  <View style={styles.inlineActions}>
                    <PrimaryButton label={t(language, "general")} onPress={() => setFocusMode("general")} variant={focusMode === "general" ? "primary" : "secondary"} style={styles.inlineButton} />
                    <PrimaryButton label={t(language, "topicFocus")} onPress={() => setFocusMode("topic")} variant={focusMode === "topic" ? "primary" : "secondary"} style={styles.inlineButton} />
                  </View>

                  {focusMode === "topic" ? (
                    <>
                      <Text style={styles.sectionLabel}>{t(language, "topicLabel")}</Text>
                      <Text style={styles.helperText}>{t(language, "selectOneOrMoreTopics")}</Text>
                      {useCustomSubject ? (
                        <>
                          <TextInput
                            value={customTopicLabel}
                            onChangeText={setCustomTopicLabel}
                            placeholder={t(language, "enterCustomTopics")}
                            placeholderTextColor="#8092A7"
                            multiline
                            numberOfLines={3}
                            textAlignVertical="top"
                            style={[styles.input, styles.multilineTopicInput]}
                          />
                          <Text style={styles.helperText}>{t(language, "multipleCustomTopicsHint")}</Text>
                        </>
                      ) : selectedSubject ? (
                        <>
                          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
                            {selectedSubject.topics.map((entry) => (
                              <Pressable
                                key={entry.id}
                                onPress={() => {
                                  setTopicIds((current) =>
                                    current.includes(entry.id)
                                      ? current.filter((topicId) => topicId !== entry.id)
                                      : [...current, entry.id]
                                  );
                                }}
                                style={[styles.choiceChip, topicIds.includes(entry.id) ? styles.choiceChipActive : null]}
                              >
                                <Text style={[styles.choiceChipText, topicIds.includes(entry.id) ? styles.choiceChipTextActive : null]}>{entry.label}</Text>
                              </Pressable>
                            ))}
                            <Pressable
                              onPress={() => {
                                if (useCustomTopic) setCustomTopicLabel("");
                                setUseCustomTopic((current) => !current);
                              }}
                              style={[styles.choiceChip, useCustomTopic ? styles.choiceChipActive : null]}
                            >
                              <Text style={[styles.choiceChipText, useCustomTopic ? styles.choiceChipTextActive : null]}>{t(language, "otherTopic")}</Text>
                            </Pressable>
                          </ScrollView>
                          {useCustomTopic ? (
                            <>
                              <TextInput
                                value={customTopicLabel}
                                onChangeText={setCustomTopicLabel}
                                placeholder={t(language, "enterCustomTopics")}
                                placeholderTextColor="#8092A7"
                                multiline
                                numberOfLines={3}
                                textAlignVertical="top"
                                style={[styles.input, styles.multilineTopicInput]}
                              />
                              <Text style={styles.helperText}>{t(language, "multipleCustomTopicsHint")}</Text>
                            </>
                          ) : null}
                          {combinedTopicPreview.length > 0 ? (
                            <Text style={styles.helperText}>
                              {t(language, "topicFocusLabel", { topic: combinedTopicPreview.join(", ") })}
                            </Text>
                          ) : null}
                        </>
                      ) : null}
                    </>
                  ) : null}

                  <Text style={styles.sectionLabel}>Difficulty</Text>
                  <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
                    {difficultyOptions.map((entry) => (
                      <Pressable key={entry} onPress={() => setDifficulty(entry)} style={[styles.choiceChip, entry === difficulty ? styles.choiceChipActive : null]}>
                        <Text style={[styles.choiceChipText, entry === difficulty ? styles.choiceChipTextActive : null]}>{getDifficultyLabel(language, entry)}</Text>
                      </Pressable>
                    ))}
                  </ScrollView>

                  <View style={styles.dualInputRow}>
                    <View style={styles.dualInputItem}>
                      <Text style={styles.sectionLabel}>Level</Text>
                      <TextInput value={level} onChangeText={setLevel} keyboardType="number-pad" style={styles.input} />
                    </View>
                    <View style={styles.dualInputItem}>
                      <Text style={styles.sectionLabel}>Question count</Text>
                      <TextInput value={questionCount} onChangeText={setQuestionCount} keyboardType="number-pad" style={styles.input} />
                    </View>
                  </View>

                  <Pressable style={styles.sectionToggleSecondary} onPress={() => setActivityDetailsExpanded((current) => !current)}>
                    <Text style={styles.sectionLabel}>{t(language, "activityDetailsLabel")}</Text>
                    <Text style={styles.sectionToggleIcon}>{activityDetailsExpanded ? "-" : "+"}</Text>
                  </Pressable>

                  {activityDetailsExpanded ? (
                    <>
                      {isTimedActivity(activityType) ? (
                        <>
                          <View style={styles.dualInputRow}>
                            <View style={styles.dualInputItem}>
                              <Text style={styles.sectionLabel}>{t(language, "testDate")}</Text>
                              <Pressable onPress={() => openDatePicker("startDate")} style={styles.pickerTrigger}>
                                <Text style={[styles.pickerValue, !startDate ? styles.pickerPlaceholder : null]}>
                                  {startDate || t(language, "selectDate")}
                                </Text>
                              </Pressable>
                            </View>
                            <View style={styles.dualInputItem}>
                              <Text style={styles.sectionLabel}>{t(language, "durationSeconds")}</Text>
                              <TextInput value={durationSeconds} onChangeText={setDurationSeconds} keyboardType="number-pad" style={styles.input} />
                            </View>
                          </View>

                          <View style={styles.dualInputRow}>
                            <View style={styles.dualInputItem}>
                              <Text style={styles.sectionLabel}>{t(language, "startTimeLabel")}</Text>
                              <Pressable onPress={() => openTimePicker("startTime")} style={styles.pickerTrigger}>
                                <Text style={[styles.pickerValue, !startTime ? styles.pickerPlaceholder : null]}>
                                  {startTime || t(language, "selectTime")}
                                </Text>
                              </Pressable>
                            </View>
                            <View style={styles.dualInputItem}>
                              <Text style={styles.sectionLabel}>{t(language, "endTimeLabel")}</Text>
                              <View style={styles.readOnlyField}>
                                <Text style={styles.readOnlyValue}>{computedTestEndAt ? computedTestEndTimeLabel : t(language, "setStartTimeAndDuration")}</Text>
                              </View>
                            </View>
                          </View>

                          <View style={styles.dualInputRow}>
                            <View style={styles.dualInputItem}>
                              <Text style={styles.sectionLabel}>{t(language, "customQuestion")}</Text>
                              <PrimaryButton
                                label={showCustomQuestionForm ? t(language, "hideCustomQuestion") : t(language, "customQuestion")}
                                variant="secondary"
                                onPress={() => setShowCustomQuestionForm((current) => !current)}
                              />
                            </View>
                          </View>
                        </>
                      ) : (
                        <>
                          <View style={styles.dualInputRow}>
                            <View style={styles.dualInputItem}>
                              <Text style={styles.sectionLabel}>{t(language, "deadlineDate")}</Text>
                              <Pressable onPress={() => openDatePicker("deadlineDate")} style={styles.pickerTrigger}>
                                <Text style={[styles.pickerValue, !deadlineDate ? styles.pickerPlaceholder : null]}>
                                  {deadlineDate || t(language, "selectDate")}
                                </Text>
                              </Pressable>
                            </View>
                          </View>

                          <View style={styles.dualInputRow}>
                            <View style={styles.dualInputItem}>
                              <Text style={styles.sectionLabel}>{t(language, "deadlineTime")}</Text>
                              <Pressable onPress={() => openTimePicker("deadlineTime")} style={styles.pickerTrigger}>
                                <Text style={[styles.pickerValue, !deadlineTime ? styles.pickerPlaceholder : null]}>
                                  {deadlineTime || t(language, "selectTime")}
                                </Text>
                              </Pressable>
                            </View>
                            <View style={styles.dualInputItem}>
                              <Text style={styles.sectionLabel}>{t(language, "customQuestion")}</Text>
                              <PrimaryButton
                                label={showCustomQuestionForm ? t(language, "hideCustomQuestion") : t(language, "customQuestion")}
                                variant="secondary"
                                onPress={() => setShowCustomQuestionForm((current) => !current)}
                              />
                            </View>
                          </View>
                        </>
                      )}

                      <Text style={styles.sectionLabel}>{t(language, "resultsLabel")}</Text>
                      <View style={styles.inlineActions}>
                        <PrimaryButton label={t(language, "privateLabel")} onPress={() => setResultVisibility("private")} variant={resultVisibility === "private" ? "primary" : "secondary"} style={styles.inlineButton} />
                        <PrimaryButton label={t(language, "publicLabel")} onPress={() => setResultVisibility("public")} variant={resultVisibility === "public" ? "primary" : "secondary"} style={styles.inlineButton} />
                      </View>

                      <Text style={styles.sectionLabel}>Answer format</Text>
                      <Pressable style={styles.dropdownTrigger} onPress={() => setAssessmentFormatDropdownOpen((current) => !current)}>
                        <Text style={styles.dropdownValue}>
                          {assessmentFormat === "objective" ? "Objective only" : assessmentFormat === "written" ? "Written only" : "Objective and written"}
                        </Text>
                        <MaterialIcons name={assessmentFormatDropdownOpen ? "expand-less" : "expand-more"} size={24} color={palette.navy} />
                      </Pressable>
                      {assessmentFormatDropdownOpen ? (
                        <View style={styles.dropdownMenu}>
                          {[
                            ["objective", "Objective only", "Automatically marked by Quiks"],
                            ["written", "Written only", "Marked by the teacher"],
                            ["mixed", "Objective and written", "Final score follows teacher marking"],
                          ].map(([value, label, hint]) => (
                            <Pressable key={value} style={styles.dropdownOption} onPress={() => selectAssessmentFormat(value as ClassroomAssessmentFormat)}>
                              <Text style={styles.dropdownOptionTitle}>{label}</Text>
                              <Text style={styles.dropdownOptionHint}>{hint}</Text>
                            </Pressable>
                          ))}
                        </View>
                      ) : null}
                      {assessmentFormat === "mixed" ? (
                        <View style={styles.questionSplitCard}>
                          <Text style={styles.sectionLabel}>Question split</Text>
                          <View style={styles.dualInputRow}>
                            <View style={styles.dualInputItem}>
                              <Text style={styles.helperText}>Objective questions</Text>
                              <TextInput value={objectiveQuestionCount} onChangeText={setObjectiveQuestionCount} keyboardType="number-pad" style={styles.input}/>
                            </View>
                            <View style={styles.dualInputItem}>
                              <Text style={styles.helperText}>Written questions</Text>
                              <TextInput value={writtenQuestionCount} onChangeText={setWrittenQuestionCount} keyboardType="number-pad" style={styles.input}/>
                            </View>
                          </View>
                          <Text style={mixedQuestionCountsValid ? styles.helperText : styles.candidateErrorText}>
                            {mixedQuestionCountsValid
                              ? `${parsedObjectiveQuestionCount} objective + ${parsedWrittenQuestionCount} written = ${desiredQuestionCount} total.`
                              : `Both counts must be at least 1 and add up to the total question count of ${desiredQuestionCount}.`}
                          </Text>
                          {mixedQuestionCountsValid && acceptedQuestions.length < desiredQuestionCount ? (
                            <Text style={styles.helperText}>Next AI candidates: {nextCandidateType === "written" ? "Written" : "Objective"}</Text>
                          ) : null}
                        </View>
                      ) : null}

                      <Text style={styles.sectionLabel}>Import a question paper</Text>
                      <PrimaryButton label="Upload Word or TXT" variant="secondary" onPress={importQuestionDocument} loading={importingQuestionDocument}/>
                      <Text style={styles.helperText}>Embedded PNG, JPEG and WebP diagrams are retained from Word files. Use numbered questions, lettered options and an Answer.</Text>

                      <Text style={styles.sectionLabel}>{t(language, "questionOrderLabel")}</Text>
                      <View style={styles.inlineActions}>
                        <PrimaryButton label={t(language, "sameForAll")} onPress={() => setQuestionOrderMode("same")} variant={questionOrderMode === "same" ? "primary" : "secondary"} style={styles.inlineButton} />
                        <PrimaryButton label={t(language, "shufflePerStudent")} onPress={() => setQuestionOrderMode("shuffled")} variant={questionOrderMode === "shuffled" ? "primary" : "secondary"} style={styles.inlineButton} />
                      </View>

                      {isTimedActivity(activityType) ? <>
                        <Text style={styles.sectionLabel}>Assessment delivery</Text>
                        <View style={styles.inlineActions}><PrimaryButton label="Standard test" onPress={() => setAssessmentMode("standard")} variant={assessmentMode === "standard" ? "primary" : "secondary"} style={styles.inlineButton}/><PrimaryButton label="CBT mode" onPress={() => setAssessmentMode("cbt")} variant={assessmentMode === "cbt" ? "primary" : "secondary"} style={styles.inlineButton}/></View>
                        <Text style={styles.sectionLabel}>Exam delivery mode</Text>
                        <View style={styles.inlineActions}>
                          <PrimaryButton label="Online only" onPress={() => setDeliveryMode("online")} variant={deliveryMode === "online" ? "primary" : "secondary"} style={styles.inlineButton}/>
                          <PrimaryButton label="Offline + Quiks sync" onPress={() => { setDeliveryMode("offline_sync"); setDeploymentFormat("android"); setOfflineResponseMode("device_export"); }} variant={deliveryMode === "offline_sync" ? "primary" : "secondary"} style={styles.inlineButton}/>
                          <PrimaryButton label="Standalone offline" onPress={() => setDeliveryMode("offline_standalone")} variant={deliveryMode === "offline_standalone" ? "primary" : "secondary"} style={styles.inlineButton}/>
                        </View>
                        {deliveryMode !== "online" ? <View style={styles.questionCard}>
                          <Text style={styles.helperText}>{deliveryMode === "offline_sync" ? "Answers are saved offline and submitted to Quiks when the device reconnects." : "The school keeps and marks responses locally; nothing is sent back to Quiks."}</Text>
                          <Text style={styles.sectionLabel}>Deployment format</Text>
                          <View style={styles.inlineActions}>
                            <PrimaryButton label="Quiks Exam Player" onPress={() => { setDeploymentFormat("android"); if (offlineResponseMode === "exam_hub") setOfflineResponseMode("device_export"); }} variant={deploymentFormat === "android" ? "primary" : "secondary"} style={styles.inlineButton}/>
                            <PrimaryButton label="Exam Hub" onPress={() => { setDeliveryMode("offline_standalone"); setDeploymentFormat("exam_hub"); setOfflineResponseMode("exam_hub"); }} variant={deploymentFormat === "exam_hub" ? "primary" : "secondary"} style={styles.inlineButton}/>
                            <PrimaryButton label="Printable paper" onPress={() => { setDeliveryMode("offline_standalone"); setDeploymentFormat("printable_pdf"); setOfflineResponseMode("paper"); }} variant={deploymentFormat === "printable_pdf" ? "primary" : "secondary"} style={styles.inlineButton}/>
                          </View>
                          <Text style={styles.sectionLabel}>Response handling</Text>
                          <View style={styles.inlineActions}>
                            <PrimaryButton label="Answer on paper" onPress={() => { setDeliveryMode("offline_standalone"); setDeploymentFormat("printable_pdf"); setOfflineResponseMode("paper"); }} variant={offlineResponseMode === "paper" ? "primary" : "secondary"} style={styles.inlineButton}/>
                            <PrimaryButton label="Save/export on device" onPress={() => setOfflineResponseMode("device_export")} variant={offlineResponseMode === "device_export" ? "primary" : "secondary"} style={styles.inlineButton}/>
                            <PrimaryButton label="Submit to Exam Hub" onPress={() => { setDeliveryMode("offline_standalone"); setDeploymentFormat("exam_hub"); setOfflineResponseMode("exam_hub"); }} variant={offlineResponseMode === "exam_hub" ? "primary" : "secondary"} style={styles.inlineButton}/>
                          </View>
                          <View style={styles.inlineActions}><View style={styles.flexInput}><Text style={styles.sectionLabel}>Package expiry date</Text><TextInput value={packageExpiryDate} onChangeText={setPackageExpiryDate} placeholder="YYYY-MM-DD" style={styles.input}/></View><View style={styles.flexInput}><Text style={styles.sectionLabel}>Expiry time</Text><TextInput value={packageExpiryTime} onChangeText={setPackageExpiryTime} placeholder="HH:MM" style={styles.input}/></View><View style={styles.flexInput}><Text style={styles.sectionLabel}>Maximum devices</Text><TextInput value={offlineMaxDevices} onChangeText={setOfflineMaxDevices} keyboardType="number-pad" style={styles.input}/></View></View>
                          <View style={styles.switchRow}><Switch value={includeTeacherPackage} onValueChange={setIncludeTeacherPackage}/><Text style={styles.helperText}>Create a separate password-protected teacher marking package</Text></View>
                          {deliveryMode === "offline_standalone" ? <View style={styles.switchRow}><Switch value={allowLocalResponseExport} onValueChange={setAllowLocalResponseExport}/><Text style={styles.helperText}>Allow the school to export responses locally</Text></View> : null}
                          <View style={styles.switchRow}><Switch value={showOfflineQuestionPoints} onValueChange={setShowOfflineQuestionPoints}/><Text style={styles.helperText}>Show assigned marks to candidates</Text></View>
                        </View> : null}
                        <Text style={styles.sectionLabel}>Leaving the activity</Text>
                        <Pressable style={styles.dropdownTrigger} onPress={() => setExitPolicyDropdownOpen((current) => !current)}>
                          <Text style={styles.dropdownValue}>
                            {exitPolicy === "warn_record" ? "Warn and record" : exitPolicy === "confirm_submit" ? "Auto-submit on confirmed exit" : "Strict CBT mode"}
                          </Text>
                          <MaterialIcons name={exitPolicyDropdownOpen ? "expand-less" : "expand-more"} size={24} color={palette.navy} />
                        </Pressable>
                        {exitPolicyDropdownOpen ? <View style={styles.dropdownMenu}>{[
                          ["warn_record", "Warn and record", "The student may return; every exit is recorded."],
                          ["confirm_submit", "Auto-submit on confirmed exit", "A confirmed in-app exit submits saved work."],
                          ["strict_submit", "Strict CBT mode", "Changing screen, tab or app submits saved work."],
                        ].map(([value, label, hint]) => <Pressable key={value} style={styles.dropdownOption} onPress={() => { setExitPolicy(value as ClassroomExitPolicy); setExitPolicyDropdownOpen(false); }}><Text style={styles.dropdownOptionTitle}>{label}</Text><Text style={styles.dropdownOptionHint}>{hint}</Text></Pressable>)}</View> : null}
                        {assessmentMode === "cbt" ? <View style={styles.questionCard}>
                          <Text style={styles.sectionLabel}>Attempts allowed</Text><TextInput value={attemptsAllowed} onChangeText={setAttemptsAllowed} keyboardType="number-pad" style={styles.input}/>
                          <Text style={styles.sectionLabel}>Navigation</Text><View style={styles.inlineActions}><PrimaryButton label="Free navigation" onPress={() => setNavigationMode("free")} variant={navigationMode === "free" ? "primary" : "secondary"} style={styles.inlineButton}/><PrimaryButton label="Linear (no backtracking)" onPress={() => setNavigationMode("linear")} variant={navigationMode === "linear" ? "primary" : "secondary"} style={styles.inlineButton}/></View>
                          <Text style={styles.sectionLabel}>Option order</Text><View style={styles.inlineActions}><PrimaryButton label="Same options" onPress={() => setRandomizeOptions(false)} variant={!randomizeOptions ? "primary" : "secondary"} style={styles.inlineButton}/><PrimaryButton label="Shuffle per student" onPress={() => setRandomizeOptions(true)} variant={randomizeOptions ? "primary" : "secondary"} style={styles.inlineButton}/></View>
                          <Text style={styles.sectionLabel}>Pass mark (%)</Text><TextInput value={passMark} onChangeText={setPassMark} keyboardType="number-pad" style={styles.input}/>
                          <Text style={styles.sectionLabel}>Candidate instructions</Text><TextInput value={cbtInstructions} onChangeText={setCbtInstructions} multiline style={[styles.input, styles.textAreaInput]}/>
                          <Text style={styles.sectionLabel}>Access code (optional)</Text><TextInput value={cbtAccessCode} onChangeText={setCbtAccessCode} autoCapitalize="characters" style={styles.input}/>
                        </View> : null}
                      </> : null}

                      <View style={styles.questionCard}>
                        <Text style={styles.sectionLabel}>Reference materials (optional)</Text>
                        <Text style={styles.helperText}>Add a passage, story, essay, diagram, chart or other source that several questions will use. Select a reference before generating or adding its linked questions.</Text>
                        {referenceMaterials.map((reference) => {
                          const linkedCount = acceptedQuestions.filter((question) => question.referenceMaterialId === reference.id).length;
                          return (
                            <View key={reference.id} style={styles.referenceMaterialCard}>
                              <Text style={styles.questionPrompt}>{reference.title}</Text>
                              <Text style={styles.helperText}>{reference.type === "text" ? "Text reference" : reference.type === "image" ? "Image reference" : "Text and image"} · {linkedCount} linked question{linkedCount === 1 ? "" : "s"}</Text>
                              {reference.content ? <Text style={styles.referencePreviewText} numberOfLines={4}>{reference.content}</Text> : null}
                              {reference.image ? <Image source={{ uri: `data:${reference.image.mimeType};base64,${reference.image.dataBase64}` }} style={styles.questionImagePreview} resizeMode="contain"/> : null}
                              <View style={styles.inlineActions}>
                                <PrimaryButton label={activeReferenceMaterialId === reference.id ? "Selected for new questions" : "Use for new questions"} onPress={() => setActiveReferenceMaterialId(reference.id)} variant={activeReferenceMaterialId === reference.id ? "primary" : "secondary"} style={styles.inlineButton}/>
                                <PrimaryButton label="Remove" onPress={() => removeReferenceMaterial(reference.id)} variant="ghost" style={styles.inlineButton}/>
                              </View>
                            </View>
                          );
                        })}
                        {activeReferenceMaterialId ? <PrimaryButton label="New questions: no reference" variant="secondary" onPress={() => setActiveReferenceMaterialId(null)}/> : null}
                        <PrimaryButton label={showReferenceForm ? "Close reference form" : "Add reference material"} variant="secondary" onPress={() => setShowReferenceForm((current) => !current)}/>
                        {showReferenceForm ? (
                          <View style={styles.referenceMaterialForm}>
                            <Text style={styles.sectionLabel}>Reference title</Text>
                            <TextInput value={referenceTitle} onChangeText={setReferenceTitle} placeholder="e.g. Study the water-cycle diagram" style={styles.input}/>
                            <Text style={styles.sectionLabel}>Learner instructions</Text>
                            <TextInput value={referenceInstructions} onChangeText={setReferenceInstructions} placeholder="Use this material to answer Questions 1–5" multiline style={[styles.input, styles.textAreaInput]}/>
                            <Text style={styles.sectionLabel}>Passage, story, essay or source text</Text>
                            <TextInput value={referenceContent} onChangeText={setReferenceContent} placeholder="Paste or type the reference text here" multiline style={[styles.input, styles.referenceTextArea]}/>
                            <View style={styles.inlineActions}>
                              <PrimaryButton label={importingReferenceDocument ? "Importing…" : "Import Word/text"} variant="secondary" onPress={importReferenceDocument} loading={importingReferenceDocument} style={styles.inlineButton}/>
                              <PrimaryButton label={referenceImage ? "Replace diagram/image" : "Upload diagram/image"} variant="secondary" onPress={chooseReferenceImage} style={styles.inlineButton}/>
                            </View>
                            {referenceImage ? <View style={styles.questionImagePreviewWrap}><Image source={{ uri: `data:${referenceImage.mimeType};base64,${referenceImage.dataBase64}` }} style={styles.questionImagePreview} resizeMode="contain"/><PrimaryButton label="Remove image" variant="ghost" onPress={() => setReferenceImage(undefined)} compact/></View> : null}
                            <PrimaryButton label="Save reference material" onPress={addReferenceMaterial}/>
                          </View>
                        ) : null}
                      </View>

                      {showCustomQuestionForm ? (
                        <View style={styles.questionCard}>
                          {assessmentFormat === "mixed" ? <><Text style={styles.sectionLabel}>Question type</Text><View style={styles.inlineActions}><PrimaryButton label="Objective" onPress={() => setCustomQuestionType("objective")} disabled={acceptedObjectiveQuestionCount >= desiredObjectiveQuestionCount} variant={customQuestionType === "objective" ? "primary" : "secondary"} style={styles.inlineButton}/><PrimaryButton label="Written" onPress={() => setCustomQuestionType("written")} disabled={acceptedWrittenQuestionCount >= desiredWrittenQuestionCount} variant={customQuestionType === "written" ? "primary" : "secondary"} style={styles.inlineButton}/></View></> : null}
                          <Text style={styles.sectionLabel}>{t(language, "promptLabel")}</Text>
                          <TextInput value={customQuestionPrompt} onChangeText={setCustomQuestionPrompt} placeholder={t(language, "enterYourQuestion")} placeholderTextColor="#8092A7" style={[styles.input, styles.textAreaInput]} multiline />
                          <Text style={styles.sectionLabel}>Marks for this question (1–100)</Text>
                          <TextInput value={customQuestionPoints} onChangeText={setCustomQuestionPoints} keyboardType="decimal-pad" style={styles.input}/>
                          <PrimaryButton label={customQuestionImage ? "Replace question image" : "Add labelled image"} variant="secondary" onPress={chooseCustomQuestionImage}/>
                          {customQuestionImage ? <View style={styles.questionImagePreviewWrap}><Image source={{ uri: `data:${customQuestionImage.mimeType};base64,${customQuestionImage.dataBase64}` }} style={styles.questionImagePreview} resizeMode="contain"/><PrimaryButton label="Remove image" variant="ghost" onPress={() => setCustomQuestionImage(undefined)} compact/></View> : null}
                          {customQuestionType === "objective" ? customQuestionOptions.map((option, index) => (
                            <View key={`custom-option-${index}`} style={styles.customOptionRow}>
                              <TextInput
                                value={option}
                                onChangeText={(value) => setCustomQuestionOptions((current) => current.map((entry, optionIndex) => (optionIndex === index ? value : entry)))}
                                placeholder={t(language, "optionLabel", { number: index + 1 })}
                                placeholderTextColor="#7C8EA3"
                                style={[styles.input, styles.customOptionInput]}
                              />
                              <Pressable onPress={() => setCustomQuestionAnswerIndex(index)} style={[styles.answerPick, customQuestionAnswerIndex === index ? styles.answerPickActive : null]}>
                                <Text style={[styles.answerPickText, customQuestionAnswerIndex === index ? styles.answerPickTextActive : null]}>
                                  {customQuestionAnswerIndex === index ? t(language, "correctOption") : t(language, "markCorrect")}
                                </Text>
                              </Pressable>
                            </View>
                          )) : <><Text style={styles.sectionLabel}>Marking guide</Text><TextInput value={customQuestionMarkingGuide} onChangeText={setCustomQuestionMarkingGuide} placeholder="State the points expected in a good answer" placeholderTextColor="#7C8EA3" style={[styles.input, styles.textAreaInput]} multiline/><Text style={styles.sectionLabel}>Maximum words</Text><TextInput value={customQuestionMaxWords} onChangeText={setCustomQuestionMaxWords} keyboardType="number-pad" style={styles.input}/></>}
                          {customQuestionType === "objective" ? <TextInput value={customQuestionExplanation} onChangeText={setCustomQuestionExplanation} placeholder={t(language, "explanationOptional")} placeholderTextColor="#7C8EA3" style={[styles.input, styles.textAreaInput]} multiline /> : null}
                          <PrimaryButton label={t(language, "addCustomQuestion")} onPress={addCustomQuestion} />
                        </View>
                      ) : null}

                      <Text style={styles.sectionLabel}>{t(language, "questionCountLabel")} ({acceptedQuestions.length}/{desiredQuestionCount})</Text>
                      {acceptedQuestions.length < desiredQuestionCount ? (
                        currentCandidateQuestion ? (
                          <View style={styles.questionCard}>
                            <MathText value={currentCandidateQuestion.prompt} textStyle={styles.questionPrompt} />
                            <Text style={styles.helperText}>{currentCandidateQuestion.type === "written" ? "Written" : "Objective"}{currentCandidateQuestion.type === "written" && currentCandidateQuestion.markingGuide ? ` · Marking guide: ${currentCandidateQuestion.markingGuide}` : ""}</Text>
                            {currentCandidateQuestion.options.map((option, index) => (
                              <MathText
                                key={`${currentCandidateQuestion.id}-option-${index}`}
                                value={`${index + 1}. ${option}`}
                                textStyle={styles.optionPreview}
                              />
                            ))}
                            <Text style={styles.sectionLabel}>Marks for this question (1–100)</Text>
                            <TextInput
                              value={questionPointsDrafts[currentCandidateQuestion.id] ?? String(currentCandidateQuestion.points ?? 1)}
                              onChangeText={(value) => setQuestionPointsDrafts((current) => ({ ...current, [currentCandidateQuestion.id]: value }))}
                              keyboardType="decimal-pad"
                              style={styles.input}
                            />
                            <View style={styles.inlineActions}>
                              <PrimaryButton label={t(language, "accept")} onPress={() => acceptCandidate(currentCandidateQuestion)} style={styles.inlineButton} />
                              <PrimaryButton label={t(language, "skip")} variant="secondary" onPress={skipCandidate} style={styles.inlineButton} />
                            </View>
                          </View>
                        ) : (
                          <>
                            {candidateLoadError ? <Text style={styles.candidateErrorText}>{candidateLoadError}</Text> : null}
                            <PrimaryButton label={candidateQuestions.length === 0 ? t(language, "loadQuestionCandidates") : t(language, "loadMoreQuestions")} onPress={generateCandidates} loading={candidateLoading} />
                          </>
                        )
                      ) : (
                        <>
                          {activityPublishError ? (
                            <View style={styles.publishErrorCard} accessibilityRole="alert">
                              <MaterialIcons name="error-outline" size={20} color="#B42318" />
                              <Text style={styles.publishErrorText}>{activityPublishError}</Text>
                            </View>
                          ) : null}
                          {selectedClass?.schoolId ? <View style={styles.questionCard}>
                            <Text style={styles.sectionLabel}>School administrator review</Text>
                            <Text style={styles.helperText}>Grant the school administrator access to review these questions before students can see the activity.</Text>
                            <View style={styles.inlineActions}>
                              <PrimaryButton label="Publish directly" variant={!administratorReviewRequired ? "primary" : "secondary"} onPress={() => setAdministratorReviewRequired(false)} disabled={administratorReviewLocked} style={styles.inlineButton}/>
                              <PrimaryButton label="Send for review" variant={administratorReviewRequired ? "primary" : "secondary"} onPress={() => setAdministratorReviewRequired(true)} style={styles.inlineButton}/>
                            </View>
                            {administratorReviewLocked ? <Text style={styles.helperText}>This activity is already in the administrator-review workflow. Editing it will submit it for review again.</Text> : null}
                          </View> : null}
                          <View style={styles.inlineActions}>
                            <PrimaryButton label={t(language, "reviewLabel")} variant="secondary" onPress={() => { setIsReviewingQuestions(true); setReviewPage(0); }} style={styles.inlineButton} />
                            <PrimaryButton label={administratorReviewRequired ? "Submit for administrator review" : editingActivityId ? t(language, "saveChanges") : activityType === "exam" ? "Publish Exam" : activityType === "test" ? t(language, "publishTest") : t(language, "publishAssignment")} onPress={publishAssignment} loading={publishingAssignment} style={styles.inlineButton} />
                          </View>
                        </>
                      )}

                      {isReviewingQuestions ? (
                        <View style={styles.reviewWrap}>
                          <Text style={styles.sectionLabel}>{t(language, "reviewLabel")}</Text>
                          {reviewQuestions.map((question) => (
                            <View key={question.id} style={styles.questionCard}>
                              {question.image ? <Image source={{ uri: `data:${question.image.mimeType};base64,${question.image.dataBase64}` }} style={styles.questionImagePreview} resizeMode="contain"/> : null}
                              <MathText value={question.prompt} textStyle={styles.questionPrompt} />
                              <Text style={styles.helperText}>{question.type === "written" ? "Written" : "Objective"}</Text>
                              <Text style={styles.helperText}>Reference: {referenceMaterials.find((reference) => reference.id === question.referenceMaterialId)?.title ?? "None"}</Text>
                              <View style={styles.chipRow}>
                                <Pressable onPress={() => setAcceptedQuestions((current) => current.map((entry) => entry.id === question.id ? { ...entry, referenceMaterialId: undefined } : entry))} style={[styles.choiceChip, !question.referenceMaterialId ? styles.choiceChipActive : null]}><Text style={[styles.choiceChipText, !question.referenceMaterialId ? styles.choiceChipTextActive : null]}>No reference</Text></Pressable>
                                {referenceMaterials.map((reference) => <Pressable key={`${question.id}-${reference.id}`} onPress={() => setAcceptedQuestions((current) => current.map((entry) => entry.id === question.id ? { ...entry, referenceMaterialId: reference.id } : entry))} style={[styles.choiceChip, question.referenceMaterialId === reference.id ? styles.choiceChipActive : null]}><Text style={[styles.choiceChipText, question.referenceMaterialId === reference.id ? styles.choiceChipTextActive : null]}>{reference.title}</Text></Pressable>)}
                              </View>
                              <Text style={styles.sectionLabel}>Marks for this question (1–100)</Text>
                              <TextInput
                                value={questionPointsDrafts[question.id] ?? String(question.points ?? 1)}
                                onChangeText={(value) => setQuestionPointsDrafts((current) => ({ ...current, [question.id]: value }))}
                                keyboardType="decimal-pad"
                                style={styles.input}
                              />
                              <PrimaryButton label={t(language, "remove")} variant="secondary" onPress={() => removeAcceptedQuestion(question.id)} />
                            </View>
                          ))}
                          <View style={styles.inlineActions}>
                            <PrimaryButton label={t(language, "previous")} variant="secondary" onPress={() => setReviewPage((current) => Math.max(0, current - 1))} disabled={reviewPage === 0} style={styles.inlineButton} />
                            <PrimaryButton label={t(language, "next")} variant="secondary" onPress={() => setReviewPage((current) => Math.min(reviewPageCount - 1, current + 1))} disabled={reviewPage >= reviewPageCount - 1} style={styles.inlineButton} />
                          </View>
                        </View>
                      ) : null}
                    </>
                  ) : null}
                    </>
                  ) : null}
                </View>
              </>
            ) : null}
          </>
        ) : (
          <>
            <View style={styles.card}>
              <Text style={styles.cardTitle}>{t(language, "joinClass")}</Text>
              <TextInput
                value={joinCode}
                onChangeText={setJoinCode}
                placeholder={t(language, "enterClassCode")}
                placeholderTextColor="#8092A7"
                style={styles.input}
                autoCapitalize="characters"
              />
              <PrimaryButton label={t(language, "requestJoin")} onPress={requestJoin} loading={saving} />
            </View>

            <View style={styles.card}>
              <Text style={styles.cardTitle}>{t(language, "invites")}</Text>
              {pendingStudentInvites.length === 0 ? (
                <Text style={styles.helperText}>{t(language, "noInvites")}</Text>
              ) : (
                pendingStudentInvites.map(({ classroom, membership }) => (
                  <View key={membership.membershipId} style={styles.requestCard}>
                    <Text style={styles.classTitle}>{classroom.className}</Text>
                    <Text style={styles.classMeta}>{t(language, "teacherLabel")}: {classroom.teacherName}</Text>
                    <View style={styles.inlineActions}>
                      <PrimaryButton
                        label={t(language, "accept")}
                        onPress={() => respondToMembership(classroom, membership, "approve")}
                        style={styles.inlineButton}
                      />
                      <PrimaryButton
                        label={t(language, "reject")}
                        variant="secondary"
                        onPress={() => respondToMembership(classroom, membership, "reject")}
                        style={styles.inlineButton}
                      />
                    </View>
                  </View>
                ))
              )}
            </View>
          </>
        )}

        <View style={styles.card}>
          <Text style={styles.cardTitle}>{profile.role === "teacher" ? t(language, "publishedActivities") : t(language, "classActivities")}</Text>
          {profile.role === "teacher" && selectedClass ? (
            <Text style={styles.helperText}>Showing activities for {selectedClass.className}.</Text>
          ) : null}
          {visibleActivities.length === 0 ? (
            <Text style={styles.helperText}>{t(language, "noActivitiesYet")}</Text>
          ) : (
            visibleActivities.map((activity) => (
              <View key={activity.activityId} style={styles.classCard}>
                <Text style={styles.classTitle}>{activity.title}</Text>
                <Text style={styles.classMeta}>
                  {activityTypeLabel(activity.type, language)} | {getSubjectDisplayName(activity.subjectId, activity.subjectName, language)} | {activity.grade} | {t(language, "levelLabel")} {activity.level}
                </Text>
                {profile.role === "teacher" && activity.administratorReviewRequired ? <Text style={activity.reviewStatus === "changes_requested" ? styles.candidateErrorText : styles.classMeta}>
                  {activity.reviewStatus === "pending_review" ? "Awaiting school administrator review" : activity.reviewStatus === "changes_requested" ? `Changes requested${activity.reviewComment ? `: ${activity.reviewComment}` : ""}` : activity.reviewStatus === "approved" ? "Approved — ready for you to publish" : activity.reviewStatus === "published" ? "Approved and published" : "Administrator review not submitted"}
                </Text> : null}
                {activity.externalResultEntry ? (
                  <Text style={styles.classMeta}>Teacher-entered external result · {activity.submissionCount} student result{activity.submissionCount === 1 ? "" : "s"}</Text>
                ) : null}
                <Text style={styles.classMeta}>
                  {activity.status === "closed"
                    ? t(language, "closedLabel")
                    : activity.submitted
                      ? t(language, "submittedLabel")
                      : activity.status === "scheduled"
                        ? t(language, "startsLabel", { value: new Date(activity.startAt).toLocaleString() })
                        : t(language, "openUntilLabel", { value: new Date(activity.endAt).toLocaleString() })}
                </Text>
                {!activity.externalResultEntry ? <Text style={styles.classMeta}>{t(language, "questionsLabel", { count: activity.questionCount })}</Text> : null}
                {profile.role === "teacher" ? (
                  <View style={styles.activityActionRow}>
                    {activity.reviewStatus === "approved" ? <PrimaryButton label="Publish approved activity" onPress={() => void publishApprovedActivity(activity)} loading={classActionLoading} style={styles.activityActionButton} compact/> : null}
                    {!activity.externalResultEntry ? <PrimaryButton
                      label={canEditScheduledActivity(activity) ? t(language, "edit") : t(language, "locked")}
                      variant="secondary"
                      onPress={() => editActivity(activity)}
                      loading={classActionLoading}
                      style={styles.activityActionButton}
                      compact
                      disabled={!canEditScheduledActivity(activity)}
                    /> : null}
                    <PrimaryButton
                      label={t(language, "resultsAction")}
                      variant="secondary"
                      onPress={() => openActivityDashboard(activity)}
                      style={styles.activityActionButton}
                      compact
                    />
                    {!activity.externalResultEntry ? <PrimaryButton
                      label={t(language, "duplicate")}
                      onPress={() => duplicateActivity(activity)}
                      loading={classActionLoading}
                      style={styles.activityActionButton}
                      compact
                    /> : null}
                    <PrimaryButton
                      label="Delete"
                      variant="ghost"
                      onPress={() => removeActivity(activity)}
                      loading={classActionLoading}
                      style={styles.activityActionButton}
                      compact
                    />
                  </View>
                ) : (
                  <>
                  {activity.accessCodeRequired && !activity.submitted && activity.status === "open" ? <TextInput value={activityAccessCodes[activity.activityId] ?? ""} onChangeText={(value) => setActivityAccessCodes((current) => ({ ...current, [activity.activityId]: value }))} autoCapitalize="characters" placeholder="CBT access code" placeholderTextColor="#8092A7" style={styles.input}/> : null}
                  <PrimaryButton
                    label={
                      activity.submitted
                        ? t(language, "viewResult")
                        : activity.status === "closed"
                          ? t(language, "viewResult")
                          : activity.status === "scheduled"
                            ? t(language, "waitForStart")
                            : t(language, "start", { mode: activityTypeLabel(activity.type, language).toLowerCase() })
                    }
                    onPress={() =>
                      activity.submitted || activity.status === "closed"
                        ? openStudentResult(activity)
                        : openActivity(activity)
                    }
                    disabled={activity.status === "scheduled"}
                  />
                  </>
                )}
              </View>
            ))
          )}
        </View>
          </>
        ) : selectedClass ? (
          classroomPage === "notes" ? (
            <ClassroomLessonNotes
              profile={profile}
              classId={selectedClass.classId}
              className={selectedClass.className}
              schoolLinked={Boolean(selectedClass.schoolId)}
              onActivityCreated={async () => {
                await refreshClassroomData();
                setClassroomPage("activities");
              }}
            />
          ) : (
            <ClassroomChat profile={profile} classId={selectedClass.classId} className={selectedClass.className} />
          )
        ) : (
          <View style={styles.card}>
            <Text style={styles.cardTitle}>{profile.role === "teacher" ? "First create a class" : "First join a class"}</Text>
            <PrimaryButton label="Open Class Activities" onPress={() => setClassroomPage("activities")} />
          </View>
        )}
      </ScrollView>
      <Modal
        visible={showInviteLinkOptions}
        transparent
        animationType="fade"
        onRequestClose={() => setShowInviteLinkOptions(false)}
      >
        <Pressable style={styles.modalBackdrop} onPress={() => setShowInviteLinkOptions(false)}>
          <Pressable style={styles.shareModalCard} onPress={(event) => event.stopPropagation()}>
            <Text style={styles.modalTitle}>{t(language, "shareClassInvite")}</Text>
            <Text style={styles.helperText}>{t(language, "shareClassInviteHint")}</Text>
            {selectedClass ? (
              <Text style={styles.inviteLinkText}>
                {createClassroomInvitationLink(selectedClass.classCode, selectedClass.className)}
              </Text>
            ) : null}
            <View style={styles.shareGrid}>
              {[
                ["whatsapp", "WhatsApp", "chat"],
                ["email", "Email", "email"],
                ["telegram", "Telegram", "send"],
                ["sms", "SMS", "sms"],
                ["more", t(language, "moreShareApps"), "share"],
                ["copy", t(language, "copyInviteLink"), "link"],
              ].map(([channel, label, icon]) => (
                <Pressable
                  key={channel}
                  style={styles.shareOption}
                  onPress={() => void shareClassInvitation(channel as "whatsapp" | "email" | "telegram" | "sms" | "more" | "copy")}
                >
                  <MaterialIcons name={icon as never} size={24} color={palette.navy} />
                  <Text style={styles.shareOptionText}>{label}</Text>
                </Pressable>
              ))}
            </View>
            <PrimaryButton label={t(language, "cancel")} variant="ghost" onPress={() => setShowInviteLinkOptions(false)} />
          </Pressable>
        </Pressable>
      </Modal>
      <Modal visible={openPicker !== null} transparent animationType="fade" onRequestClose={() => setOpenPicker(null)}>
        <Pressable style={styles.modalBackdrop} onPress={() => setOpenPicker(null)}>
          <Pressable style={styles.modalCard} onPress={() => undefined}>
            {openPicker === "startDate" || openPicker === "deadlineDate" ? (
              <>
                <View style={styles.modalHeader}>
                  <Pressable
                    onPress={() => canGoToPreviousMonth && setPickerMonth((current) => addMonths(current, -1))}
                    disabled={!canGoToPreviousMonth}
                    style={[styles.modalIconButton, !canGoToPreviousMonth ? styles.modalIconButtonDisabled : null]}
                  >
                    <MaterialIcons name="chevron-left" size={24} color={canGoToPreviousMonth ? palette.navy : "#A7B5C6"} />
                  </Pressable>
                  <Text style={styles.modalTitle}>
                    {pickerMonth.toLocaleString(undefined, { month: "long", year: "numeric" })}
                  </Text>
                  <Pressable onPress={() => setPickerMonth((current) => addMonths(current, 1))} style={styles.modalIconButton}>
                    <MaterialIcons name="chevron-right" size={24} color={palette.navy} />
                  </Pressable>
                </View>
                <View style={styles.calendarWeekRow}>
                  {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((day) => (
                    <Text key={day} style={styles.calendarWeekday}>
                      {day}
                    </Text>
                  ))}
                </View>
                <View style={styles.calendarGrid}>
                  {calendarDays.map((entry) => {
                    const selectedValue =
                      openPicker === "startDate"
                        ? startDate
                        : deadlineDate;
                    const todayValue = formatLocalDateValue(new Date());
                    const isSelected = selectedValue === entry.value;
                    const isPastDate = entry.value < todayValue;
                    return (
                      <Pressable
                        key={entry.key}
                        onPress={() => {
                          if (!isPastDate) {
                            selectDateValue(entry.value);
                          }
                        }}
                        disabled={isPastDate}
                        style={[
                          styles.calendarCell,
                          !entry.inMonth ? styles.calendarCellMuted : null,
                          isPastDate ? styles.calendarCellDisabled : null,
                          isSelected ? styles.calendarCellActive : null,
                        ]}
                      >
                        <Text
                          style={[
                            styles.calendarCellText,
                            !entry.inMonth ? styles.calendarCellTextMuted : null,
                            isPastDate ? styles.calendarCellTextDisabled : null,
                            isSelected ? styles.calendarCellTextActive : null,
                          ]}
                        >
                          {entry.date.getDate()}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              </>
            ) : openPicker === "deadlineTime" ? (
              <>
                <Text style={styles.modalTitle}>{t(language, "selectTimeTitle")}</Text>
                <ScrollView style={styles.modalList} nestedScrollEnabled>
                  {quarterHourOptions.map((value) => (
                    <Pressable
                      key={`deadline-${value}`}
                      onPress={() => {
                        setDeadlineTime(value);
                        setOpenPicker(null);
                      }}
                      style={[styles.modalListItem, deadlineTime === value ? styles.modalListItemActive : null]}
                    >
                      <Text style={[styles.modalListItemText, deadlineTime === value ? styles.modalListItemTextActive : null]}>{value}</Text>
                    </Pressable>
                  ))}
                </ScrollView>
              </>
            ) : (
              <>
                <Text style={styles.modalTitle}>{t(language, "selectTimeTitle")}</Text>
                <View style={styles.timePickerRow}>
                  <ScrollView style={styles.timePickerColumn} nestedScrollEnabled>
                    {hourOptions.map((hour) => (
                      <Pressable
                        key={`hour-${hour}`}
                        onPress={() => setPickerHour(hour)}
                        style={[styles.modalListItem, pickerHour === hour ? styles.modalListItemActive : null]}
                      >
                        <Text style={[styles.modalListItemText, pickerHour === hour ? styles.modalListItemTextActive : null]}>{hour}</Text>
                      </Pressable>
                    ))}
                  </ScrollView>
                  <ScrollView style={styles.timePickerColumn} nestedScrollEnabled>
                    {minuteOptions.map((minute) => (
                      <Pressable
                        key={`minute-${minute}`}
                        onPress={() => setPickerMinute(minute)}
                        style={[styles.modalListItem, pickerMinute === minute ? styles.modalListItemActive : null]}
                      >
                        <Text style={[styles.modalListItemText, pickerMinute === minute ? styles.modalListItemTextActive : null]}>{minute}</Text>
                      </Pressable>
                    ))}
                  </ScrollView>
                </View>
                <PrimaryButton label={t(language, "setTime")} onPress={confirmTimeValue} />
              </>
            )}
          </Pressable>
        </Pressable>
      </Modal>
      <Modal visible={activityGradePickerOpen} transparent animationType="fade" onRequestClose={() => setActivityGradePickerOpen(false)}><Pressable style={styles.modalBackdrop} onPress={() => setActivityGradePickerOpen(false)}><Pressable style={styles.modalCard} onPress={() => undefined}><Text style={styles.modalTitle}>Select {profile.schoolId ? profile.schoolClassNaming?.label ?? t(language, "grade") : t(language, "grade")}</Text><ScrollView style={styles.modalList} nestedScrollEnabled>{activityGradeOptions.map((value) => <Pressable key={value} style={[styles.modalListItem, grade === value && styles.modalListItemActive]} onPress={() => { setGrade(value); setActivityGradePickerOpen(false); }}><Text style={[styles.modalListItemText, grade === value && styles.modalListItemTextActive]}>{value}</Text></Pressable>)}</ScrollView><PrimaryButton label={t(language, "cancel")} variant="ghost" onPress={() => setActivityGradePickerOpen(false)}/></Pressable></Pressable></Modal>
    </AppBackground>
  );
}

const styles = StyleSheet.create({
  heroCard: {
    marginTop: 12,
    borderRadius: 28,
    backgroundColor: "rgba(255,255,255,0.1)",
    padding: 22,
  },
  heroTitle: {
    color: palette.white,
    fontSize: 32,
    fontWeight: "900",
  },
  identityRow: {
    flexDirection: "row",
    gap: 10,
    marginTop: 16,
  },
  identityChip: {
    flex: 1,
    borderRadius: 18,
    backgroundColor: "rgba(255,255,255,0.12)",
    padding: 12,
  },
  identityLabel: {
    color: "#D6ECF9",
    fontSize: 11,
    fontWeight: "800",
    textTransform: "uppercase",
  },
  identityValue: {
    color: palette.white,
    fontSize: 16,
    fontWeight: "800",
    marginTop: 6,
  },
  identityCopyHint: {
    color: "#D6ECF9",
    fontSize: 12,
    fontWeight: "700",
    marginTop: 8,
  },
  scrollContent: {
    paddingBottom: 36,
  },
  classroomTabs: {
    marginTop: 18,
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 10,
    backgroundColor: "rgba(255,255,255,0.92)",
    borderRadius: 22,
    padding: 8,
  },
  createClassPrerequisite: {
    marginTop: 18,
    backgroundColor: "rgba(255,255,255,0.96)",
    borderRadius: 22,
    padding: 16,
    gap: 8,
    ...shadows.card,
  },
  createClassPrerequisiteTitle: { color: palette.navy, fontSize: 20, fontWeight: "900" },
  createClassRow: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 10 },
  createClassInput: { flexGrow: 1, flexBasis: 220, marginTop: 0 },
  createClassButton: { flexGrow: 0, minWidth: 150 },
  classroomTab: {
    flexGrow: 1,
    flexBasis: 96,
    minHeight: 48,
    borderRadius: 16,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingHorizontal: 12,
  },
  classroomTabActive: { backgroundColor: palette.aqua },
  classroomTabText: { color: palette.navy, fontWeight: "900", fontSize: 14 },
  classroomTabTextActive: { color: "#FFFFFF" },
  centerCard: {
    marginTop: 36,
    backgroundColor: palette.white,
    borderRadius: 24,
    padding: 20,
    gap: 14,
    ...shadows.card,
  },
  centerTitle: {
    color: palette.ink,
    fontSize: 22,
    fontWeight: "800",
    lineHeight: 30,
  },
  card: {
    marginTop: 18,
    backgroundColor: palette.white,
    borderRadius: 24,
    padding: 18,
    gap: 12,
    ...shadows.card,
  },
  cardTitle: {
    color: palette.ink,
    fontSize: 22,
    fontWeight: "800",
  },
  sectionToggle: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
  },
  sectionToggleSecondary: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
    marginTop: 4,
    paddingTop: 6,
    borderTopWidth: 1,
    borderTopColor: "#EEF3F8",
  },
  sectionToggleIcon: {
    color: palette.navy,
    fontSize: 22,
    fontWeight: "800",
    lineHeight: 24,
  },
  input: {
    minHeight: 50,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "#D6E0EA",
    backgroundColor: "#F9FBFD",
    paddingHorizontal: 14,
    color: palette.ink,
  },
  multilineTopicInput: {
    minHeight: 88,
    paddingTop: 14,
    paddingBottom: 14,
  },
  loadErrorCard: {
    gap: 10,
    alignItems: "flex-start",
  },
  classroomErrorText: {
    color: palette.danger,
    fontSize: 14,
    lineHeight: 20,
  },
  pickerTrigger: {
    minHeight: 50,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "#D6E0EA",
    backgroundColor: "#F9FBFD",
    paddingHorizontal: 14,
    justifyContent: "center",
  },
  pickerValue: {
    color: palette.ink,
    fontSize: 16,
    fontWeight: "600",
  },
  pickerPlaceholder: {
    color: "#7C8EA3",
    fontWeight: "500",
  },
  pickerMenu: {
    maxHeight: 180,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "#D6E0EA",
    backgroundColor: palette.white,
  },
  pickerOption: {
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: "#EEF3F8",
  },
  pickerOptionText: {
    color: palette.ink,
    fontWeight: "600",
  },
  readOnlyField: {
    minHeight: 50,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "#D6E0EA",
    backgroundColor: "#F2F5F8",
    paddingHorizontal: 14,
    justifyContent: "center",
  },
  readOnlyValue: {
    color: palette.ink,
    fontWeight: "600",
  },
  textAreaInput: {
    minHeight: 90,
    paddingVertical: 12,
    textAlignVertical: "top",
  },
  helperText: {
    color: palette.slate,
    lineHeight: 20,
  },
  candidateErrorText: {
    color: "#B42318",
    fontWeight: "700",
    lineHeight: 20,
    textAlign: "center",
  },
  publishErrorCard: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 8,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "#FDA29B",
    backgroundColor: "#FEF3F2",
    padding: 12,
  },
  publishErrorText: {
    flex: 1,
    color: "#B42318",
    fontWeight: "700",
    lineHeight: 20,
  },
  classCard: {
    borderRadius: 18,
    borderWidth: 1,
    borderColor: "#D7E0EA",
    padding: 14,
    gap: 6,
  },
  classCardActive: {
    borderColor: palette.navy,
    backgroundColor: "#EEF8FB",
  },
  classTitle: {
    color: palette.ink,
    fontSize: 17,
    fontWeight: "800",
  },
  classMeta: {
    color: palette.slate,
    lineHeight: 20,
  },
  codeRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  copyButton: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#E8F4F7",
  },
  requestCard: {
    borderRadius: 18,
    backgroundColor: "#F6FAFD",
    padding: 14,
    gap: 8,
  },
  memberRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: "#D7E0EA",
    padding: 14,
  },
  memberMeta: {
    flex: 1,
    gap: 4,
  },
  memberAction: {
    minWidth: 110,
  },
  requestTitle: {
    color: palette.ink,
    fontSize: 16,
    fontWeight: "800",
  },
  inlineActions: {
    flexDirection: "row",
    gap: 10,
    flexWrap: "wrap",
  },
  flexInput: {
    flex: 1,
    minWidth: 150,
  },
  switchRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  inlineButton: {
    flex: 1,
    minWidth: 130,
  },
  activityActionRow: {
    flexDirection: "row",
    gap: 8,
  },
  activityActionButton: {
    flex: 1,
    minWidth: 0,
  },
  sectionLabel: {
    color: palette.slate,
    fontSize: 13,
    fontWeight: "800",
    textTransform: "uppercase",
    letterSpacing: 0.6,
  },
  chipRow: {
    gap: 8,
    paddingVertical: 2,
  },
  choiceChip: {
    borderRadius: 16,
    backgroundColor: "#F2F5F8",
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  choiceChipActive: {
    backgroundColor: palette.navy,
  },
  choiceChipText: {
    color: palette.navy,
    fontWeight: "700",
  },
  choiceChipTextActive: {
    color: palette.white,
  },
  dropdownTrigger: {
    minHeight: 54,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "#D6E0EA",
    backgroundColor: "#F9FBFD",
    paddingHorizontal: 14,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
  },
  dropdownValue: { flex: 1, color: palette.ink, fontWeight: "800" },
  dropdownMenu: { borderWidth: 1, borderColor: "#D6E0EA", borderRadius: 16, overflow: "hidden" },
  dropdownOption: { padding: 14, gap: 3, backgroundColor: palette.white, borderBottomWidth: 1, borderBottomColor: "#E8EEF3" },
  dropdownOptionTitle: { color: palette.ink, fontWeight: "800" },
  dropdownOptionHint: { color: palette.slate, fontSize: 12, lineHeight: 17 },
  dualInputRow: {
    flexDirection: "row",
    gap: 12,
  },
  dualInputItem: {
    flex: 1,
    gap: 8,
  },
  customOptionRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  customOptionInput: {
    flex: 1,
  },
  answerPick: {
    width: 42,
    height: 42,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "#D6E0EA",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#F9FBFD",
  },
  answerPickActive: {
    backgroundColor: palette.navy,
    borderColor: palette.navy,
  },
  answerPickText: {
    color: palette.navy,
    fontWeight: "800",
  },
  answerPickTextActive: {
    color: palette.white,
  },
  questionCard: {
    borderRadius: 18,
    borderWidth: 1,
    borderColor: "#D8E3EC",
    backgroundColor: "#FBFDFF",
    padding: 14,
    gap: 10,
  },
  questionSplitCard: {
    borderRadius: 18,
    borderWidth: 1,
    borderColor: "#C9DCE8",
    backgroundColor: "#F4FAFC",
    padding: 14,
    gap: 8,
  },
  questionImagePreviewWrap: { gap: 8 },
  questionImagePreview: { width: "100%", height: 240, borderRadius: 14, backgroundColor: "#EEF4F7" },
  referenceMaterialCard: { borderRadius: 16, borderWidth: 1, borderColor: "#C9DCE8", backgroundColor: "#F4FAFC", padding: 12, gap: 8 },
  referenceMaterialForm: { gap: 10, paddingTop: 4 },
  referencePreviewText: { color: palette.slate, lineHeight: 20 },
  referenceTextArea: { minHeight: 180, textAlignVertical: "top" },
  questionPrompt: {
    color: palette.ink,
    lineHeight: 22,
    fontWeight: "700",
  },
  optionPreview: {
    color: palette.slate,
    lineHeight: 20,
  },
  reviewWrap: {
    gap: 12,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: "rgba(8,17,31,0.35)",
    justifyContent: "center",
    alignItems: "center",
    padding: 20,
  },
  modalCard: {
    width: "100%",
    maxWidth: 720,
    maxHeight: "90%",
    borderRadius: 24,
    backgroundColor: palette.white,
    padding: 18,
    gap: 14,
    ...shadows.card,
  },
  shareModalCard: {
    width: "100%",
    maxWidth: 560,
    borderRadius: 24,
    backgroundColor: palette.white,
    padding: 20,
    gap: 14,
    ...shadows.card,
  },
  inviteLinkText: {
    color: palette.navy,
    fontSize: 13,
    lineHeight: 19,
  },
  shareGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 10,
  },
  shareOption: {
    width: "47%",
    minHeight: 82,
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: "#D8E3EC",
    backgroundColor: "#F8FBFD",
    padding: 12,
  },
  shareOptionText: {
    color: palette.ink,
    textAlign: "center",
    fontWeight: "800",
  },
  modalHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
  },
  modalTitle: {
    flex: 1,
    textAlign: "center",
    color: palette.ink,
    fontSize: 20,
    fontWeight: "800",
  },
  modalIconButton: {
    width: 42,
    height: 42,
    borderRadius: 21,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#EEF6FB",
  },
  modalIconButtonDisabled: {
    backgroundColor: "#F4F7FA",
  },
  calendarWeekRow: {
    flexDirection: "row",
  },
  calendarWeekday: {
    flex: 1,
    textAlign: "center",
    color: palette.slate,
    fontSize: 12,
    fontWeight: "800",
    textTransform: "uppercase",
  },
  calendarGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
  },
  calendarCell: {
    width: "14.2857%",
    aspectRatio: 1,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 14,
  },
  calendarCellMuted: {
    opacity: 0.35,
  },
  calendarCellDisabled: {
    backgroundColor: "#F4F6F8",
  },
  calendarCellActive: {
    backgroundColor: palette.navy,
  },
  calendarCellText: {
    color: palette.ink,
    fontWeight: "700",
  },
  calendarCellTextMuted: {
    color: palette.slate,
  },
  calendarCellTextDisabled: {
    color: "#B6C1CC",
  },
  calendarCellTextActive: {
    color: palette.white,
  },
  modalList: {
    maxHeight: 320,
  },
  timePickerRow: {
    flexDirection: "row",
    gap: 12,
  },
  timePickerColumn: {
    flex: 1,
    maxHeight: 280,
  },
  modalListItem: {
    paddingVertical: 14,
    paddingHorizontal: 12,
    borderBottomWidth: 1,
    borderBottomColor: "#EEF3F8",
  },
  modalListItemActive: {
    backgroundColor: "#EEF8FB",
  },
  modalListItemText: {
    color: palette.ink,
    fontSize: 16,
    fontWeight: "600",
  },
  modalListItemTextActive: {
    color: palette.navy,
    fontWeight: "800",
  },
});
