const difficultyOrder = ["Beginner", "Intermediate", "Advanced", "Expert"];

export const PUBLIC_CHAMPIONSHIP_ENTRY_WINDOW_MS = 60_000;
export const PUBLIC_CHAMPIONSHIP_ENTRY_CUTOFF_MS = 5_000;

export function publicChampionshipEntryState(startAt, now = Date.now()) {
  const start = Number(startAt);
  const current = Number(now);
  if (!Number.isFinite(start) || !Number.isFinite(current)) return "closed";
  if (current < start - PUBLIC_CHAMPIONSHIP_ENTRY_WINDOW_MS) return "waiting";
  if (current <= start - PUBLIC_CHAMPIONSHIP_ENTRY_CUTOFF_MS) return "open";
  return "closed";
}

export function championshipEliminationCount(mode, roundNumber, participantCount) {
  const count = Math.max(0, Math.floor(Number(participantCount) || 0));
  if (count <= 2) return 0;
  const requested = mode === "double" || (mode === "staggered" && roundNumber === 1) ? 2 : 1;
  return Math.min(requested, count - 2);
}

export function championshipRoundSettings(baseLevel, baseDifficulty, roundNumber) {
  const roundOffset = Math.max(0, Math.floor(Number(roundNumber) || 1) - 1);
  const difficultyIndex = Math.max(0, difficultyOrder.indexOf(baseDifficulty));
  return {
    level: Math.min(20, Math.max(1, Math.floor(Number(baseLevel) || 1) + roundOffset)),
    difficulty: difficultyOrder[Math.min(difficultyOrder.length - 1, difficultyIndex + roundOffset)],
  };
}

export function orderChampionshipStandings(standings) {
  return [...standings].sort((left, right) =>
    (right.score - left.score) ||
    (left.timeTakenSeconds - right.timeTakenSeconds) ||
    (Number(left.submittedAt ?? Number.MAX_SAFE_INTEGER) - Number(right.submittedAt ?? Number.MAX_SAFE_INTEGER)) ||
    String(left.playerId).localeCompare(String(right.playerId))
  );
}
