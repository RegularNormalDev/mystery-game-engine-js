// The example game of the replay log
// (prototype/deliverable5/interaction4/replay/replay-log): `b` is at position
// 1 and guesses, `a` does not respond in time, the game is paused, and `a` wins.
import { exportLog, pause, resume, tick } from "../../src/game/game-session.ts";
import { completeGame } from "../../src/game/game-settings.ts";
import { createTimeLimits } from "../../src/turn/turn.ts";
import { shortSeed } from "./random-states.ts";
import { answer, guess, play, start } from "./sessions.ts";
import type { GameSession } from "../../src/game/game-session.ts";
import type { ReplayLog } from "../../src/replay/replay-log.ts";

/** The whole log, as the prototype writes it. */
export const Example: ReplayLog = {
  version: 1,
  seed: shortSeed(5),
  settings: {
    playerIds: [1, 2],
    botCount: 0,
    chosenPositions: null,
    finalAnswerSetSize: 1,
    playerSetSize: 1,
    globalSize: null,
    mainActions: ["GuessAction", "FinalAnswerAction"],
    turnType: "SequentialMainTurn",
    timeLimits: { mainTurn: 30, response: 10 },
    mainTurnLimit: null,
    showSetsAtEnd: false,
  },
  startedAt: 100,
  events: [
    { type: "MoveSent", now: 110, player: 2, action: "GuessAction", move: [1] },
    { type: "TimeExpired", now: 120 },
    { type: "Paused", now: 125 },
    { type: "Resumed", now: 200 },
    {
      type: "MoveSent",
      now: 210,
      player: 1,
      action: "FinalAnswerAction",
      move: [2],
    },
  ],
};

const calls: readonly ((session: GameSession) => unknown)[] = [
  (session) => play(session, ["b", guess([1]), 110]),
  (session) => tick(session, 120),
  (session) => pause(session, 125),
  (session) => resume(session, 200),
  (session) => play(session, ["a", answer([2]), 210]),
];

/** The real game, after this many of its events. */
export function playedExample(
  eventCount = calls.length,
  seed = shortSeed(5),
): GameSession {
  const session = start(
    {
      ...completeGame(["a", "b"]),
      finalAnswerSetSize: 1,
      playerSetSize: 1,
      timeLimits: createTimeLimits(30, 10),
    },
    seed,
  );
  for (const call of calls.slice(0, eventCount)) {
    call(session);
  }
  return session;
}

/** The log that a session has written, when the case is about a game with one. */
export function logOf(session: GameSession): ReplayLog {
  const log = exportLog(session);
  if (log === null) {
    throw new Error(
      "this case needs a game with a log: expected one, got null",
    );
  }
  return log;
}
