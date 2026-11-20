import test from "node:test";
import assert from "node:assert/strict";
import {
  championshipEliminationCount,
  championshipRoundSettings,
  orderChampionshipStandings,
  publicChampionshipEntryState,
} from "./competition-championship.mjs";

test("public Championship entry opens for the final minute and closes five seconds early", () => {
  const startAt = 1_000_000;
  assert.equal(publicChampionshipEntryState(startAt, startAt - 60_001), "waiting");
  assert.equal(publicChampionshipEntryState(startAt, startAt - 60_000), "open");
  assert.equal(publicChampionshipEntryState(startAt, startAt - 5_000), "open");
  assert.equal(publicChampionshipEntryState(startAt, startAt - 4_999), "closed");
  assert.equal(publicChampionshipEntryState(startAt, startAt), "closed");
});

test("championship eliminations always preserve two finalists", () => {
  assert.equal(championshipEliminationCount("single", 1, 5), 1);
  assert.equal(championshipEliminationCount("double", 1, 5), 2);
  assert.equal(championshipEliminationCount("double", 1, 3), 1);
  assert.equal(championshipEliminationCount("staggered", 1, 6), 2);
  assert.equal(championshipEliminationCount("staggered", 2, 4), 1);
  assert.equal(championshipEliminationCount("single", 3, 2), 0);
});

test("later championship rounds increase level and difficulty", () => {
  assert.deepEqual(championshipRoundSettings(4, "Intermediate", 1), { level: 4, difficulty: "Intermediate" });
  assert.deepEqual(championshipRoundSettings(4, "Intermediate", 2), { level: 5, difficulty: "Advanced" });
  assert.deepEqual(championshipRoundSettings(20, "Expert", 5), { level: 20, difficulty: "Expert" });
});

test("championship ordering uses score, speed and stable player id", () => {
  const ordered = orderChampionshipStandings([
    { playerId: "c", score: 80, timeTakenSeconds: 50 },
    { playerId: "b", score: 90, timeTakenSeconds: 60 },
    { playerId: "a", score: 90, timeTakenSeconds: 60 },
  ]);
  assert.deepEqual(ordered.map((entry) => entry.playerId), ["a", "b", "c"]);
});
