import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useAudioPlayer } from "expo-audio";
import * as Clipboard from "expo-clipboard";
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useMemo, useRef, useState } from "react";
import { Alert, Pressable, ScrollView, Share, StyleSheet, Text, TextInput, View } from "react-native";
import { AppBackground } from "../components/AppBackground";
import { BackIconButton } from "../components/BackIconButton";
import { DemoAdBanner } from "../components/DemoAdBanner";
import { PrimaryButton } from "../components/PrimaryButton";
import { canShowAds } from "../lib/ads";
import { appVariant } from "../lib/app-variant";
import { getEffectiveStudentTier } from "../lib/academic-packages";
import { getDifficultyLabel, t } from "../lib/i18n";
import { calculateQuizTime, getLevelProgressForGrade } from "../lib/quiz";
import {
  clearPendingCompetitionChallenge,
  getPendingCompetitionChallenge,
  syncRemotePushRegistration,
  trackPendingCompetitionChallenge,
} from "../lib/notifications";
import { canJoinCompetitionToday, shouldShowUpgradePrompts } from "../lib/subscription";
import { readAppState } from "../lib/storage";
import { refreshSchoolProfileAccess } from "../lib/school-identity";
import { getLocalizedSubjects, getSubjectById, getSubjectDisplayName, getTopicById, grades } from "../lib/subjects";
import { palette, shadows } from "../lib/theme";
import {
  acceptCompetitionChallenge,
  createCompetitionChallenge,
  createGroupCompetition,
  decideCompetitionChallengeAsCreator,
  enterCompetitionChampionship,
  getGroupCompetitionStatus,
  getCompetitionStatus,
  getCompetitionChallengeStatus,
  getCompetitionLeaderboard,
  listCompetitionChallenges,
  joinGroupCompetition,
  joinCompetitionChampionship,
} from "../services/ai";
import type {
  CompetitionChallengeNotificationDiagnostics,
  CompetitionChallengeStatus,
  CompetitionChallengeSummary,
  CompetitionTopPerformer,
  ChampionshipEliminationMode,
  Difficulty,
  GroupCompetitionFormat,
  GroupCompetitionSummary,
  QuestionFocusMode,
  SessionResult,
  SubscriptionTier,
  UserProfile,
} from "../types/app";

type CompetitionScreenMode = "create" | "accept" | "waiting" | "group-lobby";
type WaitingRole = "creator" | "accepter";
type ChallengeKind = "head_to_head" | "championship" | "group";

function formatLocalStartTime(date = new Date(Date.now() + 10 * 60 * 1000)) {
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function parseLocalStartTime(value: string) {
  const timestamp = new Date(value.trim().replace(" ", "T")).getTime();
  return Number.isFinite(timestamp) ? timestamp : null;
}

function getGroupInvitationLink(code: string) {
  return `https://${appVariant.id}.quiks.site/competition?groupCode=${encodeURIComponent(code)}`;
}

function formatCountdown(target: number, now: number) {
  const seconds = Math.max(0, Math.ceil((target - now) / 1000));
  const minutes = Math.floor(seconds / 60);
  const remainder = seconds % 60;
  return `${String(minutes).padStart(2, "0")}:${String(remainder).padStart(2, "0")}`;
}

export default function CompetitionScreen() {
  const params = useLocalSearchParams<{ subjectId?: string; grade?: string; challengeId?: string; groupCode?: string }>();
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [results, setResults] = useState<SessionResult[]>([]);
  const [subscriptionTier, setSubscriptionTier] = useState<SubscriptionTier>("free");
  const [screenMode, setScreenMode] = useState<CompetitionScreenMode>("accept");
  const [challengeKind, setChallengeKind] = useState<ChallengeKind>("head_to_head");
  const [isCreatingChallenge, setIsCreatingChallenge] = useState(false);
  const [isJoiningGroup, setIsJoiningGroup] = useState(false);
  const [championshipActionId, setChampionshipActionId] = useState<string | null>(null);
  const [clockNow, setClockNow] = useState(Date.now());
  const [groupStartTime, setGroupStartTime] = useState(formatLocalStartTime);
  const [groupFormat, setGroupFormat] = useState<GroupCompetitionFormat>("one_off");
  const [championshipEliminationMode, setChampionshipEliminationMode] = useState<ChampionshipEliminationMode>("single");
  const [groupJoinCode, setGroupJoinCode] = useState(typeof params.groupCode === "string" ? params.groupCode.toUpperCase() : "");
  const [activeGroup, setActiveGroup] = useState<GroupCompetitionSummary | null>(null);
  const [acceptingChallengeId, setAcceptingChallengeId] = useState<string | null>(null);
  const [challenges, setChallenges] = useState<CompetitionChallengeSummary[]>([]);
  const [topPerformers, setTopPerformers] = useState<CompetitionTopPerformer[]>([]);
  const [activeChallenge, setActiveChallenge] = useState<CompetitionChallengeSummary | null>(null);
  const [waitingRole, setWaitingRole] = useState<WaitingRole | null>(null);
  const [selectedSubjectId, setSelectedSubjectId] = useState<string | null>(params.subjectId ?? null);
  const [grade, setGrade] = useState(() =>
    typeof params.grade === "string" && grades.includes(params.grade) ? params.grade : grades[0]
  );
  const [focusMode, setFocusMode] = useState<QuestionFocusMode>("general");
  const [topicId, setTopicId] = useState<string | null>(null);
  const [difficulty, setDifficulty] = useState<Difficulty>(appVariant.defaultDifficulty);
  const [selectedLevel, setSelectedLevel] = useState(1);
  const [levelTouched, setLevelTouched] = useState(false);
  const [isTopicDropdownOpen, setIsTopicDropdownOpen] = useState(false);
  const [isDecidingChallenge, setIsDecidingChallenge] = useState(false);
  const notifiedAcceptedRef = useRef(false);
  const acceptedSoundPlayer = useAudioPlayer(require("../assets/audio/challenge-accepted.wav"));
  const language = profile?.language ?? "en";
  const localizedSubjects = useMemo(() => getLocalizedSubjects(language), [language]);
  const subject = getSubjectById(selectedSubjectId ?? undefined, language) ?? null;
  const setupSubject = subject ?? localizedSubjects[0] ?? null;
  const canJoinMoreCompetitions = canJoinCompetitionToday(subscriptionTier, results);

  useEffect(() => {
    const interval = setInterval(() => setClockNow(Date.now()), 1000);
    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    void (async () => {
      const state = await readAppState();
      let current = state.profiles.find((item) => item.id === state.currentProfileId) ?? null;
      if (current?.schoolMembershipId) current = await refreshSchoolProfileAccess(current);
      setProfile(current);
      setResults(current ? state.results[current.id] ?? [] : []);
      setSubscriptionTier(getEffectiveStudentTier(current, state.subscriptionTier));
    })();
  }, []);

  useEffect(() => {
    if (!profile) {
      return;
    }

    let cancelled = false;

    const loadPendingChallenge = async () => {
      try {
        const pendingChallenge =
          typeof params.challengeId === "string" && params.challengeId
            ? { challengeId: params.challengeId, source: "notification" as const }
            : await getPendingCompetitionChallenge().then((pending) =>
                pending && pending.playerId === profile.id
                  ? { challengeId: pending.challengeId, source: "storage" as const }
                  : null
              );

        if (!pendingChallenge) {
          return;
        }

        const response = await getCompetitionChallengeStatus({
          challengeId: pendingChallenge.challengeId,
          playerId: profile.id,
        });

        if (cancelled) {
          return;
        }

        if (
          response.status === "not_found" ||
          response.status === "declined" ||
          response.status === "cancelled"
        ) {
          await clearPendingCompetitionChallenge();
          return;
        }

        if (response.challenge?.format === "championship") {
          setActiveChallenge(response.challenge);
          if (response.groupCompetition) {
            setActiveGroup(response.groupCompetition);
            setScreenMode("group-lobby");
            if (response.competition) openStartedGroupCompetition(response.competition);
          } else {
            setScreenMode("accept");
          }
          return;
        }

        if (response.challenge) {
          setActiveChallenge(response.challenge);
          setWaitingRole(response.challenge.creatorId === profile.id ? "creator" : "accepter");
          setScreenMode("waiting");
        }

        if (response.status === "accepted" && response.competition) {
          router.replace({
            pathname: "/session",
            params: {
              subjectId: response.challenge?.subjectId ?? params.subjectId ?? "",
              grade: response.challenge?.grade ?? params.grade ?? "",
              level: String(response.challenge?.level ?? 1),
              difficulty: response.challenge?.difficulty ?? appVariant.defaultDifficulty,
              focusMode: response.challenge?.focusMode ?? "general",
              topicId: response.challenge?.topicId,
              competitionId: response.competition.competitionId,
              competitionOpponentName: response.competition.opponentName,
              autoStart: "1",
              mode: "quiz",
            },
          });
          return;
        }
      } catch {
        // Leave the screen available for manual refresh from the competition board.
      }
    };

    void loadPendingChallenge();

    return () => {
      cancelled = true;
    };
  }, [params.challengeId, params.grade, params.subjectId, profile]);

  const levelProgress = useMemo(() => {
    if (!setupSubject) {
      return [{ level: 1, isPassed: false, isNextUnlocked: true }];
    }
    return getLevelProgressForGrade(results, setupSubject.id, grade);
  }, [grade, results, setupSubject]);

  useEffect(() => {
    setLevelTouched(false);
  }, [grade, setupSubject?.id]);

  useEffect(() => {
    const availableLevels = levelProgress.map((entry) => entry.level);
    const preferredLevel = availableLevels[availableLevels.length - 1];
    if (availableLevels.length === 0) {
      setSelectedLevel(1);
      return;
    }

    setSelectedLevel((current) => {
      if (!levelTouched) {
        return preferredLevel;
      }

      if (availableLevels.includes(current)) {
        return current;
      }
      return preferredLevel;
    });
  }, [levelProgress, levelTouched]);

  useEffect(() => {
    if (!setupSubject) {
      return;
    }

    if (focusMode === "topic") {
      const hasCurrentTopic = topicId && setupSubject.topics.some((topic) => topic.id === topicId);
      if (!hasCurrentTopic) {
        setTopicId(setupSubject.topics[0]?.id ?? null);
      }
      return;
    }

    setTopicId(null);
    setIsTopicDropdownOpen(false);
  }, [focusMode, setupSubject, topicId]);

  const selectedTopic = useMemo(() => getTopicById(setupSubject, topicId ?? undefined), [setupSubject, topicId]);

  useEffect(() => {
    if (screenMode !== "accept" || !profile) {
      return;
    }

    let cancelled = false;
    const tick = async () => {
      try {
        const [challengeResponse, leaderboardResponse] = await Promise.all([
          listCompetitionChallenges({
            playerId: profile.id,
          }),
          getCompetitionLeaderboard({
            playerId: profile.id,
          }),
        ]);
        if (!cancelled) {
          setChallenges(challengeResponse.challenges);
          setTopPerformers(leaderboardResponse.performers);
        }
      } catch {
        // Keep the current list on screen.
      }
    };

    tick();
    const interval = setInterval(tick, 4000);
    return () => {
      cancelled = true;
      clearInterval(interval);
    };
  }, [profile, screenMode, subject?.id]);

  useEffect(() => {
    if (!profile || screenMode === "waiting") {
      return;
    }

    let cancelled = false;

    const recoverMatchedCompetition = async () => {
      try {
        const response = await getCompetitionStatus({ playerId: profile.id });
        if (cancelled || response.status !== "matched" || !response.competition) {
          return;
        }

        const pendingChallenge = await getPendingCompetitionChallenge();
        if (cancelled || !pendingChallenge) {
          return;
        }

        await clearPendingCompetitionChallenge();
        router.replace({
          pathname: "/session",
          params: {
            subjectId: pendingChallenge.subjectId,
            grade: pendingChallenge.grade,
            level: pendingChallenge.level,
            difficulty: pendingChallenge.difficulty,
            focusMode: pendingChallenge.focusMode,
            topicId: pendingChallenge.topicId,
            competitionId: response.competition.competitionId,
            competitionOpponentName: response.competition.opponentName,
            autoStart: "1",
            mode: "quiz",
          },
        });
      } catch {
        // If recovery fails, the normal competition screen stays available.
      }
    };

    void recoverMatchedCompetition();

    return () => {
      cancelled = true;
    };
  }, [profile, screenMode]);

  useEffect(() => {
    if (screenMode !== "waiting" || !profile || !activeChallenge) {
      return;
    }

    const interval = setInterval(async () => {
      try {
        const response = await getCompetitionChallengeStatus({
          challengeId: activeChallenge.challengeId,
          playerId: profile.id,
        });

        if (response.challenge) {
          setActiveChallenge(response.challenge);
        }

        if (response.status === "awaiting_creator_confirmation") {
          return;
        }

        if (response.status === "accepted" && response.competition) {
          await clearPendingCompetitionChallenge();
          if (!notifiedAcceptedRef.current) {
            notifiedAcceptedRef.current = true;
            try {
              acceptedSoundPlayer.seekTo(0);
              acceptedSoundPlayer.play();
            } catch {
              // Keep the acceptance notification visible even if audio fails.
            }
            Alert.alert(t(language, "challengeAccepted"));
          }

          router.replace({
            pathname: "/session",
            params: {
              subjectId: activeChallenge.subjectId,
              grade: activeChallenge.grade,
              level: String(activeChallenge.level),
              difficulty: activeChallenge.difficulty,
              focusMode: activeChallenge.focusMode,
              topicId: activeChallenge.topicId,
              competitionId: response.competition.competitionId,
              competitionOpponentName: response.competition.opponentName,
              autoStart: "1",
              mode: "quiz",
            },
          });
          return;
        }

        if (response.status === "declined" || response.status === "cancelled" || response.status === "not_found") {
          await clearPendingCompetitionChallenge();
          setActiveChallenge(null);
          setWaitingRole(null);
          setScreenMode("accept");
          Alert.alert("Challenge cancelled", "This challenge will not continue.");
        }
      } catch {
        // Stay on the waiting page.
      }
    }, 3000);

    return () => clearInterval(interval);
  }, [activeChallenge, language, profile, screenMode]);

  const createChallenge = async () => {
    if (!profile || !setupSubject) {
      return;
    }
    if (!canJoinMoreCompetitions) {
      Alert.alert(t(language, "competitionArena"), t(language, "freeCompetitionLimitReached"), [
        { text: t(language, "cancel"), style: "cancel" },
        { text: t(language, "upgradeToPro"), onPress: () => router.push({ pathname: "/subscription", params: { source: "competition" } } as never) },
      ]);
      return;
    }

    const isPublicChampionship = challengeKind === "championship";
    const startAt = isPublicChampionship ? parseLocalStartTime(groupStartTime) : null;
    if (isPublicChampionship && (!startAt || startAt < Date.now() + 90_000)) {
      Alert.alert("Championship start time", "Schedule a public Championship at least 90 seconds from now.");
      return;
    }

    setIsCreatingChallenge(true);
    try {
      await syncRemotePushRegistration();
      const response = await createCompetitionChallenge({
        subject: setupSubject,
        grade,
        level: selectedLevel,
        difficulty,
        focusMode,
        topicId: selectedTopic?.id,
        topicLabel: selectedTopic?.label,
        profile,
        durationSeconds: calculateQuizTime(selectedLevel),
        format: isPublicChampionship ? "championship" : "head_to_head",
        startAt: startAt ?? undefined,
        eliminationMode: isPublicChampionship ? championshipEliminationMode : undefined,
      });
      if (isPublicChampionship) {
        setChallenges((current) => [response.challenge, ...current.filter((item) => item.challengeId !== response.challenge.challengeId)]);
        setScreenMode("accept");
        Alert.alert("Championship created", "It is now visible on the competition dashboard. Competitors can select Join Championship to register interest.");
        return;
      }
      notifiedAcceptedRef.current = false;
      setActiveChallenge(response.challenge);
      setWaitingRole("creator");
      await trackPendingCompetitionChallenge({
        challengeId: response.challenge.challengeId,
        playerId: profile.id,
        playerLanguage: language,
        subjectId: response.challenge.subjectId,
        grade: response.challenge.grade,
        level: String(response.challenge.level),
        difficulty: response.challenge.difficulty,
        focusMode: response.challenge.focusMode,
        topicId: response.challenge.topicId,
      });
      setScreenMode("waiting");
      Alert.alert(t(language, "challengeCreated"), t(language, "challengeCreatedHint"));
    } finally {
      setIsCreatingChallenge(false);
    }
  };

  const createScheduledGroupCompetition = async () => {
    if (!profile || !setupSubject) {
      return;
    }
    if (!canJoinMoreCompetitions) {
      Alert.alert(t(language, "competitionArena"), t(language, "freeCompetitionLimitReached"), [
        { text: t(language, "cancel"), style: "cancel" },
        { text: t(language, "upgradeToPro"), onPress: () => router.push({ pathname: "/subscription", params: { source: "competition" } } as never) },
      ]);
      return;
    }

    const startAt = parseLocalStartTime(groupStartTime);
    if (!startAt || startAt < Date.now() + 30_000) {
      Alert.alert(t(language, "groupCompetitionStartTime"), t(language, "invalidStartTime"));
      return;
    }

    setIsCreatingChallenge(true);
    try {
      const response = await createGroupCompetition({
        subject: setupSubject,
        grade,
        level: selectedLevel,
        difficulty,
        focusMode,
        topicId: selectedTopic?.id,
        topicLabel: selectedTopic?.label,
        profile,
        durationSeconds: calculateQuizTime(selectedLevel),
        startAt,
        format: groupFormat,
        eliminationMode: groupFormat === "championship" ? championshipEliminationMode : undefined,
      });
      setActiveGroup(response.groupCompetition);
      setGroupJoinCode(response.groupCompetition.code);
      setScreenMode("group-lobby");
      Alert.alert(t(language, "groupCompetitionLobby"), `Invitation code: ${response.groupCompetition.code}`);
    } catch (error) {
      Alert.alert(t(language, "groupCompetition"), error instanceof Error ? error.message : "The group competition could not be created.");
    } finally {
      setIsCreatingChallenge(false);
    }
  };

  useEffect(() => {
    if (!profile || typeof params.groupCode !== "string" || !params.groupCode.trim()) return;
    let cancelled = false;
    void getGroupCompetitionStatus({ code: params.groupCode.trim().toUpperCase(), playerId: profile.id })
      .then((response) => {
        if (cancelled) return;
        setActiveGroup(response.groupCompetition);
        setGroupJoinCode(response.groupCompetition.code);
        setScreenMode("group-lobby");
        if (response.status === "started" && response.competition) openStartedGroupCompetition(response.competition);
      })
      .catch(() => {
        // Keep the join form available when the code is invalid or the learner is not a participant.
      });
    return () => { cancelled = true; };
  }, [params.groupCode, profile]);

  const joinScheduledGroupCompetition = async () => {
    if (!profile || !groupJoinCode.trim()) {
      return;
    }
    if (!canJoinMoreCompetitions) {
      Alert.alert(t(language, "competitionArena"), t(language, "freeCompetitionLimitReached"), [
        { text: t(language, "cancel"), style: "cancel" },
        { text: t(language, "upgradeToPro"), onPress: () => router.push({ pathname: "/subscription", params: { source: "competition" } } as never) },
      ]);
      return;
    }

    setIsJoiningGroup(true);
    try {
      const response = await joinGroupCompetition({ code: groupJoinCode.trim().toUpperCase(), profile });
      setActiveGroup(response.groupCompetition);
      setGroupJoinCode(response.groupCompetition.code);
      setScreenMode("group-lobby");
    } catch (error) {
      Alert.alert(t(language, "joinGroupCompetition"), error instanceof Error ? error.message : "That invitation could not be joined.");
    } finally {
      setIsJoiningGroup(false);
    }
  };

  const openStartedGroupCompetition = (competition: NonNullable<Awaited<ReturnType<typeof getGroupCompetitionStatus>>["competition"]>) => {
    if (!activeGroup) {
      return;
    }
    router.replace({
      pathname: "/session",
      params: {
        subjectId: activeGroup.subjectId,
        grade: activeGroup.grade,
        level: String(competition.level ?? activeGroup.level),
        difficulty: competition.difficulty ?? activeGroup.difficulty,
        focusMode: activeGroup.focusMode,
        topicId: activeGroup.topicId,
        competitionId: competition.competitionId,
        competitionOpponentName: competition.opponentName,
        autoStart: "1",
        mode: "quiz",
      },
    });
  };

  useEffect(() => {
    if (screenMode !== "group-lobby" || !activeGroup || !profile) {
      return;
    }

    let cancelled = false;
    const poll = async () => {
      try {
        const response = await getGroupCompetitionStatus({
          groupCompetitionId: activeGroup.groupCompetitionId,
          playerId: profile.id,
        });
        if (cancelled) {
          return;
        }
        setActiveGroup(response.groupCompetition);
        if (response.status === "started" && response.competition) {
          openStartedGroupCompetition(response.competition);
        }
      } catch {
        // Keep the lobby visible while a transient request is retried.
      }
    };

    void poll();
    const interval = setInterval(poll, 2000);
    return () => {
      cancelled = true;
      clearInterval(interval);
    };
  }, [activeGroup?.groupCompetitionId, profile, screenMode]);

  const acceptChallenge = async (challenge: CompetitionChallengeSummary) => {
    if (!profile) {
      return;
    }
    if (!canJoinMoreCompetitions) {
      Alert.alert(t(language, "competitionArena"), t(language, "freeCompetitionLimitReached"), [
        { text: t(language, "cancel"), style: "cancel" },
        { text: t(language, "upgradeToPro"), onPress: () => router.push({ pathname: "/subscription", params: { source: "competition" } } as never) },
      ]);
      return;
    }

    setAcceptingChallengeId(challenge.challengeId);
    try {
      const response = await acceptCompetitionChallenge({
        challengeId: challenge.challengeId,
        playerId: profile.id,
        profile,
      });
      setActiveChallenge(response.challenge);
      setWaitingRole("accepter");
      setScreenMode("waiting");
      Alert.alert("Challenge accepted", `Waiting for ${challenge.creatorName} to confirm and start the competition.`);
    } finally {
      setAcceptingChallengeId(null);
    }
  };

  const joinPublicChampionship = async (challenge: CompetitionChallengeSummary) => {
    if (!profile) return;
    if (!canJoinMoreCompetitions) {
      Alert.alert(t(language, "competitionArena"), t(language, "freeCompetitionLimitReached"));
      return;
    }
    setChampionshipActionId(challenge.challengeId);
    try {
      await syncRemotePushRegistration();
      const response = await joinCompetitionChampionship({
        challengeId: challenge.challengeId,
        playerId: profile.id,
        profile,
      });
      setChallenges((current) => current.map((item) => item.challengeId === challenge.challengeId ? response.challenge : item));
      Alert.alert("Championship joined", "You will be notified one minute before it starts. Return and select Enter to join the live lobby.");
    } catch (error) {
      Alert.alert("Join Championship", error instanceof Error ? error.message : "The Championship could not be joined.");
    } finally {
      setChampionshipActionId(null);
    }
  };

  const enterPublicChampionship = async (challenge: CompetitionChallengeSummary) => {
    if (!profile) return;
    setChampionshipActionId(challenge.challengeId);
    try {
      const response = await enterCompetitionChampionship({
        challengeId: challenge.challengeId,
        playerId: profile.id,
        profile,
      });
      setActiveChallenge(response.challenge);
      setActiveGroup(response.groupCompetition);
      setScreenMode("group-lobby");
      if (response.status === "started" && response.competition) openStartedGroupCompetition(response.competition);
    } catch (error) {
      Alert.alert("Enter Championship", error instanceof Error ? error.message : "The Championship lobby could not be opened.");
    } finally {
      setChampionshipActionId(null);
    }
  };

  const decideAsCreator = async (decision: "accept" | "decline") => {
    if (!profile || !activeChallenge) {
      return;
    }

    setIsDecidingChallenge(true);
    try {
      const response = await decideCompetitionChallengeAsCreator({
        challengeId: activeChallenge.challengeId,
        playerId: profile.id,
        decision,
      });

      if (decision === "decline" || response.status === "declined" || response.status === "cancelled") {
        await clearPendingCompetitionChallenge();
        setActiveChallenge(null);
        setWaitingRole(null);
        setScreenMode("accept");
        Alert.alert("Challenge cancelled", "You declined the challenge, so the competition has been cancelled.");
        return;
      }

      if (response.competition) {
        await clearPendingCompetitionChallenge();
        router.replace({
          pathname: "/session",
          params: {
            subjectId: activeChallenge.subjectId,
            grade: activeChallenge.grade,
            level: String(activeChallenge.level),
            difficulty: activeChallenge.difficulty,
            focusMode: activeChallenge.focusMode,
            topicId: activeChallenge.topicId,
            competitionId: response.competition.competitionId,
            competitionOpponentName: response.competition.opponentName,
            autoStart: "1",
            mode: "quiz",
          },
        });
      }
    } finally {
      setIsDecidingChallenge(false);
    }
  };

  const getWaitingBody = (challenge: CompetitionChallengeSummary, status: CompetitionChallengeStatus, role: WaitingRole | null) => {
    if (status === "awaiting_creator_confirmation" && role === "creator") {
      return `${challenge.acceptedByName ?? "Another learner"} accepted your challenge. Accept to start the competition in 10 seconds, or decline to cancel it.`;
    }

    if (status === "awaiting_creator_confirmation" && role === "accepter") {
      return `Waiting for ${challenge.creatorName} to confirm your challenge before the competition begins.`;
    }

    return t(language, "waitingForAcceptance");
  };

  const getPushDiagnostics = (
    challenge: CompetitionChallengeSummary,
    role: WaitingRole | null
  ): CompetitionChallengeNotificationDiagnostics | null => {
    if (role === "creator") {
      return challenge.creatorNotification ?? null;
    }

    if (role === "accepter") {
      return challenge.accepterNotification ?? null;
    }

    return null;
  };

  const formatPushDiagnosticText = (
    diagnostics: CompetitionChallengeNotificationDiagnostics | null,
    role: WaitingRole | null
  ) => {
    if (!diagnostics) {
      return null;
    }

    const target = role === "creator" ? "creator" : "accepter";

    switch (diagnostics.lastStatus) {
      case "sent":
        return `Push alert sent to the ${target} device.`;
      case "sending":
        return `Sending push alert to the ${target} device...`;
      case "not_registered":
        return `No registered push device was found for the ${target}. Open the app on that learner and allow notifications.`;
      case "failed":
        return diagnostics.lastError
          ? `Push delivery failed: ${diagnostics.lastError}`
          : `Push delivery failed for the ${target} device.`;
      case "pending":
      default:
        return "Push diagnostics are waiting for the next competition update.";
    }
  };

  if (!profile) {
    return (
      <AppBackground>
        <View style={styles.card}>
          <Text style={styles.title}>{t(language, "chooseLearner")}</Text>
          <Text style={styles.text}>{t(language, "pickLearnerFirst")}</Text>
          <PrimaryButton label={t(language, "backHome")} onPress={() => router.replace("/")} />
        </View>
      </AppBackground>
    );
  }

  const subjectSelector = (
    <View style={styles.card}>
      <Text style={styles.sectionTitle}>{appVariant.curriculumSingular === "course" ? "Course" : "Subject"}</Text>
      <View style={styles.choiceWrap}>
        {screenMode === "accept" ? (
          <Pressable
            key="all-subjects"
            onPress={() => setSelectedSubjectId(null)}
            style={[styles.choiceChip, !subject ? styles.choiceChipActive : null]}
          >
            <Text style={[styles.choiceText, !subject ? styles.choiceTextActive : null]}>{t(language, "competitionArena")}</Text>
          </Pressable>
        ) : null}
        {localizedSubjects.map((entry) => (
          <Pressable
            key={entry.id}
            onPress={() => setSelectedSubjectId(entry.id)}
            style={[styles.choiceChip, subject?.id === entry.id ? styles.choiceChipActive : null]}
          >
            <Text style={[styles.choiceText, subject?.id === entry.id ? styles.choiceTextActive : null]}>{entry.name}</Text>
          </Pressable>
        ))}
      </View>
    </View>
  );

  if (screenMode === "group-lobby" && activeGroup) {
    const invitationLink = getGroupInvitationLink(activeGroup.code);
    const isCancelled = activeGroup.status === "cancelled_insufficient_players";
    const startLabel = new Date(activeGroup.startAt).toLocaleString();

    return (
      <AppBackground>
        <BackIconButton fallbackHref="/competition" />
        <View style={styles.heroCard}>
          <Text style={styles.eyebrow}>{activeGroup.publicAccess ? "Championship Lobby" : t(language, "groupCompetitionLobby")}</Text>
          <Text style={styles.title}>{getSubjectDisplayName(activeGroup.subjectId, activeGroup.subjectName, language)}</Text>
          {!activeGroup.publicAccess ? <Text style={styles.heroText}>{t(language, "groupCompetitionCode")}: {activeGroup.code}</Text> : null}
          <Text style={styles.heroText}>
            {activeGroup.format === "championship" ? `Championship · Round ${activeGroup.currentRound}` : "One-off competition"}
          </Text>
          <Text style={styles.heroText}>{t(language, "groupCompetitionStartTime")}: {startLabel}</Text>
          {activeGroup.status === "scheduled" ? (
            <Text style={styles.heroText}>Starts in {formatCountdown(activeGroup.startAt, clockNow)}</Text>
          ) : null}
        </View>

        <View style={styles.card}>
          <Text style={styles.sectionTitle}>{t(language, "groupCompetitionParticipants")} ({activeGroup.participantCount})</Text>
          <View style={styles.participantList}>
            {activeGroup.participants.map((participant) => (
              <View key={participant.playerId} style={styles.participantRow}>
                <MaterialCommunityIcons
                  name={participant.playerId === activeGroup.winnerId ? "trophy" : participant.creator ? "crown" : "account"}
                  size={22}
                  color={participant.playerId === activeGroup.winnerId ? "#D99A00" : palette.navy}
                />
                <Text style={styles.participantName}>
                  {participant.playerName}{participant.eliminated ? ` · Eliminated in Round ${participant.eliminatedRound}` : ""}
                </Text>
                {participant.creator ? <Text style={styles.creatorLabel}>Creator</Text> : null}
              </View>
            ))}
          </View>
          {isCancelled ? (
            <Text style={styles.warningText}>
              {activeGroup.format === "championship"
                ? "This Championship was cancelled because fewer than three competitors joined before the start time."
                : t(language, "groupCompetitionCancelled")}
            </Text>
          ) : activeGroup.status === "completed" ? (
            <Text style={styles.text}>🏆 Champion: {activeGroup.winnerName ?? "Pending"}</Text>
          ) : activeGroup.status === "between_rounds" ? (
            <Text style={styles.text}>
              Round {activeGroup.currentRound} begins {activeGroup.nextRoundStartAt ? new Date(activeGroup.nextRoundStartAt).toLocaleString() : "shortly"}. Remaining competitors: {activeGroup.activeParticipantCount}.
            </Text>
          ) : activeGroup.participantCount < activeGroup.minimumParticipants ? (
            <Text style={styles.warningText}>
              {activeGroup.format === "championship"
                ? "At least three competitors must join before a Championship can start."
                : t(language, "groupCompetitionNeedsParticipants")}
            </Text>
          ) : (
            <Text style={styles.text}>The competition will open automatically at the scheduled start time.</Text>
          )}
        </View>

        {!isCancelled && !activeGroup.publicAccess ? (
          <View style={styles.actionColumn}>
            <PrimaryButton
              label={t(language, "shareGroupInvitation")}
              onPress={() => Share.share({ message: `Join my ${appVariant.appName} group competition with code ${activeGroup.code}: ${invitationLink}` })}
            />
            <PrimaryButton
              label={t(language, "copyGroupCode")}
              variant="secondary"
              onPress={() => Clipboard.setStringAsync(activeGroup.code)}
            />
            <PrimaryButton
              label={t(language, "copyInvitationLink")}
              variant="secondary"
              onPress={() => Clipboard.setStringAsync(invitationLink)}
            />
          </View>
        ) : null}
        <View style={styles.actionColumn}>
          <PrimaryButton label={t(language, "backHome")} variant="ghost" onPress={() => router.replace("/")} />
        </View>
      </AppBackground>
    );
  }

  if (screenMode === "waiting" && activeChallenge) {
    const waitingStatus = activeChallenge.status ?? "open";
    const creatorMustConfirm = waitingStatus === "awaiting_creator_confirmation" && waitingRole === "creator";
    const pushDiagnostics = getPushDiagnostics(activeChallenge, waitingRole);
    const pushDiagnosticText = formatPushDiagnosticText(pushDiagnostics, waitingRole);

    return (
      <AppBackground>
        <View style={styles.heroCard}>
          <Text style={styles.eyebrow}>{creatorMustConfirm ? t(language, "challengeAccepted") : t(language, "challengeCreated")}</Text>
          <Text style={styles.title}>{getSubjectDisplayName(activeChallenge.subjectId, activeChallenge.subjectName, language)}</Text>
          <Text style={styles.heroText}>{getWaitingBody(activeChallenge, waitingStatus, waitingRole)}</Text>
          <Text style={styles.heroText}>
            {activeChallenge.grade} | {t(language, "levelLabel")} {activeChallenge.level} | {getDifficultyLabel(language, activeChallenge.difficulty)}
          </Text>
          {pushDiagnosticText ? (
            <View style={styles.diagnosticsCard}>
              <Text style={styles.diagnosticsTitle}>Push diagnostics</Text>
              <Text
                style={[
                  styles.diagnosticsText,
                  pushDiagnostics?.lastStatus === "failed" || pushDiagnostics?.lastStatus === "not_registered"
                    ? styles.diagnosticsTextWarning
                    : null,
                ]}
              >
                {pushDiagnosticText}
              </Text>
            </View>
          ) : null}
        </View>
        <View style={styles.actionColumn}>
          {creatorMustConfirm ? (
            <>
              <PrimaryButton label="Start Competition" onPress={() => decideAsCreator("accept")} loading={isDecidingChallenge} />
              <PrimaryButton label="Decline Challenge" variant="secondary" onPress={() => decideAsCreator("decline")} disabled={isDecidingChallenge} />
            </>
          ) : null}
          <PrimaryButton label={t(language, "backHome")} variant="ghost" onPress={() => router.replace("/")} disabled={isDecidingChallenge} />
        </View>
      </AppBackground>
    );
  }

  if (screenMode === "accept") {
    return (
      <AppBackground>
        <BackIconButton fallbackHref="/" />
        <View style={styles.heroCard}>
          <Text style={styles.eyebrow}>{t(language, "challengeBoard")}</Text>
          <Text style={styles.title}>{t(language, "competitionArena")}</Text>
          <Text style={styles.heroText}>{t(language, "challengeBoardHint")}</Text>
        </View>

        <View style={styles.topActionRow}>
          <PrimaryButton
            label={t(language, "createChallenge")}
            onPress={() => {
              if (!selectedSubjectId && localizedSubjects[0]) {
                setSelectedSubjectId(localizedSubjects[0].id);
              }
              setChallengeKind("head_to_head");
              setScreenMode("create");
            }}
            style={styles.topActionButton}
            disabled={!canJoinMoreCompetitions}
          />
          <PrimaryButton
            label={t(language, "groupCompetition")}
            variant="secondary"
            onPress={() => {
              if (!selectedSubjectId && localizedSubjects[0]) {
                setSelectedSubjectId(localizedSubjects[0].id);
              }
              setChallengeKind("group");
              setScreenMode("create");
            }}
            style={styles.topActionButton}
            disabled={!canJoinMoreCompetitions}
          />
        </View>

        <View style={styles.card}>
          <Text style={styles.sectionTitle}>{t(language, "joinGroupCompetition")}</Text>
          <Text style={styles.text}>{t(language, "groupCompetitionHint")}</Text>
          <TextInput
            value={groupJoinCode}
            onChangeText={(value) => setGroupJoinCode(value.toUpperCase())}
            placeholder="Enter invitation code"
            autoCapitalize="characters"
            autoCorrect={false}
            maxLength={6}
            style={styles.codeInput}
          />
          <PrimaryButton
            label={t(language, "joinGroupCompetition")}
            onPress={joinScheduledGroupCompetition}
            loading={isJoiningGroup}
            disabled={!groupJoinCode.trim() || !canJoinMoreCompetitions}
          />
        </View>

        <View style={styles.card}>
          <Text style={styles.sectionTitle}>{t(language, "topPerformers")}</Text>
          <Text style={styles.text}>{t(language, "topPerformersHint")}</Text>
          {topPerformers.length > 0 ? (
            <View style={styles.performerList}>
              {topPerformers.map((performer, index) => (
                <View key={performer.playerId} style={styles.performerRow}>
                  <View style={styles.performerRankBadge}>
                    <Text style={styles.performerRankText}>#{index + 1}</Text>
                  </View>
                  <View style={styles.performerMeta}>
                    <Text style={styles.performerName}>{performer.playerName}</Text>
                    {performer.schoolName ? <Text style={styles.performerSchool}>{performer.schoolName}</Text> : null}
                    <Text style={styles.performerWins}>{t(language, "dailyWins", { count: performer.wins })}</Text>
                  </View>
                </View>
              ))}
            </View>
          ) : (
            <Text style={styles.text}>{t(language, "noTopPerformersYet")}</Text>
          )}
        </View>

        {shouldShowUpgradePrompts(subscriptionTier) ? (
          <View style={styles.card}>
            <Text style={styles.sectionTitle}>{t(language, "currentPlan")}</Text>
            <Text style={styles.text}>{t(language, "freeCompetitionLimitReached")}</Text>
            <PrimaryButton
              label={t(language, "upgradeToPro")}
              variant="secondary"
              onPress={() => router.push({ pathname: "/subscription" } as never)}
            />
          </View>
        ) : null}

        {canShowAds(subscriptionTier) ? <DemoAdBanner language={language} format="banner" /> : null}

        <View style={styles.card}>
          <Text style={styles.sectionTitle}>{t(language, "openChallenges")}</Text>
          {challenges.length > 0 ? (
            <View style={styles.challengeList}>
              {challenges.map((challenge) => (
                <View key={challenge.challengeId} style={styles.challengeCard}>
                  <Text style={styles.challengeTitle}>
                    {challenge.format === "championship" ? "🏆 Championship Competition" : challenge.creatorName}
                  </Text>
                  {challenge.format === "championship" ? (
                    <Text style={styles.challengeMeta}>Created by {challenge.creatorName}</Text>
                  ) : null}
                  <Text style={styles.challengeMeta}>
                    {getSubjectDisplayName(challenge.subjectId, challenge.subjectName, language)} | {challenge.grade} | {t(language, "levelLabel")} {challenge.level}
                  </Text>
                  <Text style={styles.challengeMeta}>
                    {getDifficultyLabel(language, challenge.difficulty)} | {challenge.topicLabel ?? t(language, "generalMixedPractice")}
                  </Text>
                  {challenge.format === "championship" ? (
                    <>
                      <Text style={styles.challengeMeta}>
                        Starts {challenge.startAt ? new Date(challenge.startAt).toLocaleString() : "soon"} · {challenge.interestedCount ?? 0} interested · {challenge.entrantCount ?? 0} in lobby
                      </Text>
                      {challenge.userInterested && !challenge.userEntered && challenge.entryState === "waiting" && challenge.entryOpensAt ? (
                        <Text style={styles.challengeMeta}>Joined · Enter opens in {formatCountdown(challenge.entryOpensAt, clockNow)}</Text>
                      ) : null}
                      {challenge.userInterested && !challenge.userEntered && challenge.entryState === "closed" ? (
                        <Text style={styles.warningText}>Lobby entry is closed.</Text>
                      ) : null}
                      <PrimaryButton
                        label={challenge.userEntered ? "Open Championship Lobby" : challenge.entryState === "closed" ? "Entry Closed" : challenge.userInterested && challenge.entryState === "open" ? "Enter" : challenge.userInterested ? "Championship Joined" : "Join Championship"}
                        variant="secondary"
                        onPress={() => challenge.userInterested ? enterPublicChampionship(challenge) : joinPublicChampionship(challenge)}
                        loading={championshipActionId === challenge.challengeId}
                        disabled={!canJoinMoreCompetitions || (!challenge.userEntered && (challenge.entryState === "closed" || (Boolean(challenge.userInterested) && challenge.entryState !== "open")))}
                      />
                    </>
                  ) : (
                    <PrimaryButton
                      label={t(language, "acceptChallenge")}
                      variant="secondary"
                      onPress={() => acceptChallenge(challenge)}
                      loading={acceptingChallengeId === challenge.challengeId}
                      disabled={!canJoinMoreCompetitions}
                    />
                  )}
                </View>
              ))}
            </View>
          ) : (
            <Text style={styles.text}>{t(language, "noChallengesAvailable")}</Text>
          )}
        </View>

        <View style={styles.actionColumn}>
          <PrimaryButton label={t(language, "backHome")} variant="ghost" onPress={() => router.replace("/")} />
        </View>
      </AppBackground>
    );
  }

  if (screenMode === "create" && setupSubject) {
    return (
      <AppBackground>
        <BackIconButton fallbackHref="/" />
        <View style={styles.heroCard}>
          <Text style={styles.eyebrow}>{challengeKind === "group" ? t(language, "groupCompetition") : t(language, "createChallenge")}</Text>
          <Text style={styles.title}>{setupSubject.name}</Text>
          <Text style={styles.heroText}>{challengeKind === "group" ? t(language, "groupCompetitionHint") : t(language, "createChallengeHint")}</Text>
        </View>

        {challengeKind !== "group" ? (
          <View style={styles.card}>
            <Text style={styles.sectionTitle}>Challenge format</Text>
            <View style={styles.choiceWrap}>
              <Pressable onPress={() => setChallengeKind("head_to_head")} style={[styles.choiceChip, challengeKind === "head_to_head" ? styles.choiceChipActive : null]}>
                <Text style={[styles.choiceText, challengeKind === "head_to_head" ? styles.choiceTextActive : null]}>One-to-one</Text>
              </Pressable>
              <Pressable onPress={() => setChallengeKind("championship")} style={[styles.choiceChip, challengeKind === "championship" ? styles.choiceChipActive : null]}>
                <Text style={[styles.choiceText, challengeKind === "championship" ? styles.choiceTextActive : null]}>Championship</Text>
              </Pressable>
            </View>
            <Text style={styles.text}>
              {challengeKind === "championship"
                ? "A public progressive competition. Competitors register interest, then enter the lobby during the final minute."
                : "One competitor accepts the challenge and competes against the creator."}
            </Text>
          </View>
        ) : null}

        {subjectSelector}

        <View style={styles.card}>
          <Text style={styles.sectionTitle}>{t(language, "grade")}</Text>
          <View style={styles.choiceWrap}>
            {grades.slice(0, 8).map((entry) => (
              <Pressable key={entry} onPress={() => setGrade(entry)} style={[styles.choiceChip, grade === entry ? styles.choiceChipActive : null]}>
                <Text style={[styles.choiceText, grade === entry ? styles.choiceTextActive : null]}>{entry}</Text>
              </Pressable>
            ))}
          </View>
        </View>

        <View style={styles.card}>
          <Text style={styles.sectionTitle}>{t(language, "questionFocus")}</Text>
          <View style={styles.choiceWrap}>
            <Pressable onPress={() => setFocusMode("general")} style={[styles.choiceChip, focusMode === "general" ? styles.choiceChipActive : null]}>
              <Text style={[styles.choiceText, focusMode === "general" ? styles.choiceTextActive : null]}>{t(language, "general")}</Text>
            </Pressable>
            <Pressable onPress={() => setFocusMode("topic")} style={[styles.choiceChip, focusMode === "topic" ? styles.choiceChipActive : null]}>
              <Text style={[styles.choiceText, focusMode === "topic" ? styles.choiceTextActive : null]}>
                {appVariant.id === "uni" ? t(language, "specialized") : t(language, "topicFocus")}
              </Text>
            </Pressable>
          </View>

          {focusMode === "topic" ? (
            <>
              <Text style={styles.sectionTitle}>{t(language, "chooseTopic")}</Text>
              <Pressable onPress={() => setIsTopicDropdownOpen((value) => !value)} style={[styles.dropdownTrigger, isTopicDropdownOpen ? styles.dropdownTriggerActive : null]}>
                <View style={styles.dropdownTextWrap}>
                  <Text style={styles.dropdownLabel}>{selectedTopic?.label ?? t(language, "selectTopic")}</Text>
                  <Text style={styles.dropdownHint}>{t(language, "topicPickerHint")}</Text>
                </View>
                <MaterialCommunityIcons name={isTopicDropdownOpen ? "chevron-up" : "chevron-down"} size={24} color={palette.navy} />
              </Pressable>
              {isTopicDropdownOpen ? (
                <View style={styles.dropdownMenu}>
                  <ScrollView nestedScrollEnabled style={styles.dropdownScroll} showsVerticalScrollIndicator={false}>
                    {setupSubject.topics.map((topic) => (
                      <Pressable
                        key={topic.id}
                        onPress={() => {
                          setTopicId(topic.id);
                          setIsTopicDropdownOpen(false);
                        }}
                        style={[styles.dropdownItem, topic.id === topicId ? styles.dropdownItemActive : null]}
                      >
                        <Text style={[styles.dropdownItemTitle, topic.id === topicId ? styles.dropdownItemTitleActive : null]}>{topic.label}</Text>
                        <Text style={[styles.dropdownItemText, topic.id === topicId ? styles.dropdownItemTextActive : null]}>{topic.description}</Text>
                      </Pressable>
                    ))}
                  </ScrollView>
                </View>
              ) : null}
            </>
          ) : null}
        </View>

        <View style={styles.card}>
          <Text style={styles.sectionTitle}>{t(language, "unlockedLevels")}</Text>
          <Text style={styles.text}>{t(language, "highestUnlockedSelected", { grade })}</Text>
          <View style={styles.choiceWrap}>
            {levelProgress.map((entry) => (
              <Pressable
                key={`${grade}-challenge-level-${entry.level}`}
                onPress={() => {
                  setLevelTouched(true);
                  setSelectedLevel(entry.level);
                }}
                style={[styles.levelChip, selectedLevel === entry.level ? styles.choiceChipActive : null]}
              >
                <Text style={[styles.choiceText, selectedLevel === entry.level ? styles.choiceTextActive : null]}>
                  {t(language, "levelLabel")} {entry.level}
                </Text>
              </Pressable>
            ))}
          </View>
        </View>

        <View style={styles.card}>
          <Text style={styles.sectionTitle}>{t(language, "difficulty")}</Text>
          <View style={styles.choiceWrap}>
            {(["Beginner", "Intermediate", "Advanced", "Expert"] as Difficulty[]).map((entry) => (
              <Pressable key={entry} onPress={() => setDifficulty(entry)} style={[styles.choiceChip, difficulty === entry ? styles.choiceChipActive : null]}>
                <Text style={[styles.choiceText, difficulty === entry ? styles.choiceTextActive : null]}>{getDifficultyLabel(language, entry)}</Text>
              </Pressable>
            ))}
          </View>
        </View>

        {challengeKind === "group" ? (
          <>
            <View style={styles.card}>
              <Text style={styles.sectionTitle}>Competition format</Text>
              <View style={styles.choiceWrap}>
                {(["one_off", "championship"] as GroupCompetitionFormat[]).map((entry) => (
                  <Pressable key={entry} onPress={() => setGroupFormat(entry)} style={[styles.choiceChip, groupFormat === entry ? styles.choiceChipActive : null]}>
                    <Text style={[styles.choiceText, groupFormat === entry ? styles.choiceTextActive : null]}>
                      {entry === "one_off" ? "One-off" : "Championship"}
                    </Text>
                  </Pressable>
                ))}
              </View>
              <Text style={styles.text}>
                {groupFormat === "championship"
                  ? "At least three competitors play progressively harder rounds until two finalists compete for the Championship."
                  : "Every participant competes once and the highest score wins."}
              </Text>
            </View>

            {groupFormat === "championship" ? (
              <View style={styles.card}>
                <Text style={styles.sectionTitle}>Elimination rule</Text>
                <View style={styles.choiceWrap}>
                  {(["single", "double", "staggered"] as ChampionshipEliminationMode[]).map((entry) => (
                    <Pressable key={entry} onPress={() => setChampionshipEliminationMode(entry)} style={[styles.choiceChip, championshipEliminationMode === entry ? styles.choiceChipActive : null]}>
                      <Text style={[styles.choiceText, championshipEliminationMode === entry ? styles.choiceTextActive : null]}>
                        {entry === "single" ? "Single" : entry === "double" ? "Double" : "Staggered"}
                      </Text>
                    </Pressable>
                  ))}
                </View>
                <Text style={styles.text}>
                  {championshipEliminationMode === "single"
                    ? "The lowest-ranked competitor is eliminated after each round."
                    : championshipEliminationMode === "double"
                      ? "The two lowest-ranked competitors are eliminated where possible."
                      : "Two are eliminated after Round 1, then one after each later round."}
                </Text>
              </View>
            ) : null}

            <View style={styles.card}>
              <Text style={styles.sectionTitle}>{t(language, "groupCompetitionStartTime")}</Text>
              <Text style={styles.text}>
                {groupFormat === "championship"
                  ? "Use your local time in the format YYYY-MM-DD HH:mm. At least three competitors must join."
                  : t(language, "groupCompetitionStartHint")}
              </Text>
              <TextInput
                value={groupStartTime}
                onChangeText={setGroupStartTime}
                placeholder="YYYY-MM-DD HH:mm"
                autoCapitalize="none"
                autoCorrect={false}
                style={styles.codeInput}
              />
            </View>
          </>
        ) : null}

        {challengeKind === "championship" ? (
          <>
            <View style={styles.card}>
              <Text style={styles.sectionTitle}>Elimination rule</Text>
              <View style={styles.choiceWrap}>
                {(["single", "double", "staggered"] as ChampionshipEliminationMode[]).map((entry) => (
                  <Pressable key={entry} onPress={() => setChampionshipEliminationMode(entry)} style={[styles.choiceChip, championshipEliminationMode === entry ? styles.choiceChipActive : null]}>
                    <Text style={[styles.choiceText, championshipEliminationMode === entry ? styles.choiceTextActive : null]}>
                      {entry === "single" ? "Single" : entry === "double" ? "Double" : "Staggered"}
                    </Text>
                  </Pressable>
                ))}
              </View>
              <Text style={styles.text}>
                {championshipEliminationMode === "single"
                  ? "The lowest-ranked competitor is eliminated after each round."
                  : championshipEliminationMode === "double"
                    ? "The two lowest-ranked competitors are eliminated where possible."
                    : "Two are eliminated after Round 1, then one after each later round."}
              </Text>
            </View>
            <View style={styles.card}>
              <Text style={styles.sectionTitle}>Championship start time</Text>
              <Text style={styles.text}>Use local time in the format YYYY-MM-DD HH:mm. Competitors can enter from 60 seconds until 5 seconds before this time.</Text>
              <TextInput
                value={groupStartTime}
                onChangeText={setGroupStartTime}
                placeholder="YYYY-MM-DD HH:mm"
                autoCapitalize="none"
                autoCorrect={false}
                style={styles.codeInput}
              />
            </View>
          </>
        ) : null}

        <View style={styles.actionColumn}>
          <PrimaryButton
            label={challengeKind === "group" ? t(language, "createGroupCompetition") : challengeKind === "championship" ? "Create Championship" : t(language, "createChallenge")}
            onPress={challengeKind === "group" ? createScheduledGroupCompetition : createChallenge}
            loading={isCreatingChallenge}
            disabled={!canJoinMoreCompetitions}
          />
          <PrimaryButton
            label={t(language, "acceptChallenge")}
            variant="secondary"
            onPress={() => {
              setSelectedSubjectId(null);
              setScreenMode("accept");
            }}
            disabled={isCreatingChallenge}
          />
          <PrimaryButton label={t(language, "backHome")} variant="ghost" onPress={() => router.replace("/")} />
        </View>
      </AppBackground>
    );
  }

  return null;
}

const styles = StyleSheet.create({
  heroCard: {
    marginTop: 12,
    borderRadius: 30,
    padding: 22,
    backgroundColor: "rgba(255,255,255,0.12)",
  },
  eyebrow: {
    color: "#D5F0FB",
    textTransform: "uppercase",
    letterSpacing: 1.1,
    fontSize: 12,
    fontWeight: "800",
  },
  title: {
    marginTop: 10,
    color: palette.white,
    fontSize: 30,
    fontWeight: "900",
  },
  heroText: {
    marginTop: 10,
    color: "#EAF6FC",
    lineHeight: 22,
  },
  diagnosticsCard: {
    marginTop: 14,
    borderRadius: 18,
    padding: 14,
    backgroundColor: "rgba(255,255,255,0.12)",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.16)",
    gap: 6,
  },
  diagnosticsTitle: {
    color: palette.white,
    fontSize: 13,
    fontWeight: "800",
    textTransform: "uppercase",
    letterSpacing: 0.7,
  },
  diagnosticsText: {
    color: "#EAF6FC",
    lineHeight: 20,
  },
  diagnosticsTextWarning: {
    color: "#FFE3A8",
  },
  card: {
    marginTop: 18,
    borderRadius: 24,
    backgroundColor: palette.white,
    padding: 18,
    ...shadows.card,
  },
  topActionRow: {
    marginTop: 18,
    alignItems: "flex-start",
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 12,
  },
  topActionButton: {
    minWidth: 190,
  },
  sectionTitle: {
    color: palette.ink,
    fontSize: 20,
    fontWeight: "800",
    marginBottom: 12,
  },
  text: {
    color: palette.slate,
    lineHeight: 22,
  },
  choiceWrap: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  choiceChip: {
    borderRadius: 16,
    paddingHorizontal: 12,
    paddingVertical: 10,
    backgroundColor: "#F2F5F8",
  },
  choiceChipActive: {
    backgroundColor: palette.navy,
  },
  choiceText: {
    color: palette.navy,
    fontWeight: "700",
  },
  choiceTextActive: {
    color: palette.white,
  },
  levelChip: {
    borderRadius: 16,
    paddingHorizontal: 14,
    paddingVertical: 10,
    backgroundColor: "#F2F5F8",
  },
  dropdownTrigger: {
    borderRadius: 18,
    borderWidth: 1,
    borderColor: "#D6E0EA",
    backgroundColor: "#F9FBFD",
    paddingHorizontal: 14,
    paddingVertical: 14,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
  },
  dropdownTriggerActive: {
    borderColor: palette.navy,
  },
  dropdownTextWrap: {
    flex: 1,
  },
  dropdownLabel: {
    color: palette.ink,
    fontSize: 15,
    fontWeight: "800",
  },
  dropdownHint: {
    color: palette.slate,
    marginTop: 4,
    lineHeight: 18,
    fontSize: 12,
  },
  dropdownMenu: {
    marginTop: 10,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: "#D6E0EA",
    backgroundColor: palette.white,
    overflow: "hidden",
  },
  dropdownScroll: {
    maxHeight: 260,
  },
  dropdownItem: {
    paddingHorizontal: 14,
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: "#EEF3F7",
  },
  dropdownItemActive: {
    backgroundColor: "#EAF7FD",
  },
  dropdownItemTitle: {
    color: palette.ink,
    fontSize: 14,
    fontWeight: "800",
  },
  dropdownItemTitleActive: {
    color: palette.navy,
  },
  dropdownItemText: {
    color: palette.slate,
    marginTop: 4,
    lineHeight: 18,
    fontSize: 12,
  },
  dropdownItemTextActive: {
    color: palette.navy,
  },
  challengeList: {
    gap: 12,
  },
  challengeCard: {
    borderRadius: 20,
    padding: 16,
    backgroundColor: "#F7FBFD",
    borderWidth: 1,
    borderColor: "#DFE8F0",
    gap: 8,
  },
  challengeTitle: {
    color: palette.ink,
    fontSize: 17,
    fontWeight: "800",
  },
  performerList: {
    gap: 10,
    marginTop: 14,
  },
  performerRow: {
    borderRadius: 18,
    padding: 14,
    backgroundColor: "#F7FBFD",
    borderWidth: 1,
    borderColor: "#DFE8F0",
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  performerRankBadge: {
    width: 42,
    height: 42,
    borderRadius: 21,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: palette.navy,
  },
  performerRankText: {
    color: palette.white,
    fontWeight: "900",
  },
  performerMeta: {
    flex: 1,
  },
  performerName: {
    color: palette.ink,
    fontSize: 16,
    fontWeight: "800",
  },
  performerSchool: {
    color: palette.navy,
    marginTop: 2,
    fontWeight: "700",
  },
  performerWins: {
    color: palette.slate,
    marginTop: 4,
    lineHeight: 20,
  },
  challengeMeta: {
    color: palette.slate,
    lineHeight: 20,
  },
  actionColumn: {
    gap: 12,
    marginTop: 18,
  },
  codeInput: {
    marginTop: 14,
    marginBottom: 14,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "#CAD8E3",
    backgroundColor: "#F7FBFD",
    color: palette.ink,
    fontSize: 17,
    fontWeight: "700",
    paddingHorizontal: 16,
    paddingVertical: 14,
  },
  participantList: {
    gap: 10,
  },
  participantRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    borderRadius: 16,
    backgroundColor: "#F7FBFD",
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  participantName: {
    flex: 1,
    color: palette.ink,
    fontSize: 16,
    fontWeight: "800",
  },
  creatorLabel: {
    color: palette.navy,
    fontSize: 12,
    fontWeight: "800",
    textTransform: "uppercase",
  },
  warningText: {
    marginTop: 14,
    color: palette.warn,
    lineHeight: 21,
    fontWeight: "700",
  },
});
