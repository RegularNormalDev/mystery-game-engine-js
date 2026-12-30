// Whole games played beside a copy of the session, for the cases C and E9
// (prototype/deliverable5/interaction2/game/game-session).
import assert from "node:assert/strict";

import type { Invalid } from "../../src/shared/verdict.ts";
import {
  isGameOver,
  positionOfPlayer,
  sendMove,
  viewFor,
} from "../../src/game/game-session.ts";
import { completeGame } from "../../src/game/game-settings.ts";
import { createTimeLimits } from "../../src/turn/turn.ts";
import { shortSeed } from "./random-states.ts";
import { START, answer, guess, start, viewOf } from "./sessions.ts";
import type { GameSession, SessionView } from "../../src/game/game-session.ts";

/** The settings of these games: 2 players of the client and 2 bots. */
export const settings = {
  ...completeGame(["a", "b"]),
  botCount: 2,
  timeLimits: createTimeLimits(30, 10),
};
export const GAMES = 150;
/** The session is copied after this many calls. */
const CALLS_BEFORE_COPY = 3;
/** Far more than a game needs: a game that never ends fails the case. */
const MOST_CALLS = 500;

type Call = {
  readonly playerId: string;
  readonly now: number;
  /** Left out: the client only asks for a view. */
  readonly move?: unknown;
};

/**
 * The next call of the client, chosen from what the original shows. Every
 * fourth call comes late, so the time runs out; a player of the client must
 * act at every other one: they send an allowed move, a guess of the first
 * items, or now and then a Final Answer of them.
 */
export function nextCall(
  session: GameSession,
  step: number,
  now: number,
): Call {
  if (step % 4 === 3) {
    return { playerId: "a", now: now + 40 };
  }
  const view = viewOf(session, "a", now);
  const [acting] = view.positionsToAct;
  const playerId = positionOfPlayer(session, "a") === acting ? "a" : "b";
  const { player } = viewOf(session, playerId, now);
  const firstItems = player.globalItemSet.slice(0, player.finalAnswerSetSize);
  const mainMove = step % 7 === 6 ? answer(firstItems) : guess(firstItems);
  return { playerId, now: now + 1, move: player.allowedMoves?.[0] ?? mainMove };
}

/** A view when the call has no move, or the answer to the move. */
export function apply(session: GameSession, call: Call): SessionView | Invalid {
  if (call.move === undefined) {
    return viewFor(session, call.playerId, call.now);
  }
  return sendMove(session, call.playerId, call.move, call.now);
}

type Answers = readonly (SessionView | Invalid)[];

/** Both sessions at the end, and what each one answered after the copy. */
type PlayedWithCopy = {
  readonly original: GameSession;
  readonly copy: GameSession;
  readonly answers: {
    readonly copy: Answers;
    readonly originalAfterCopy: Answers;
  };
  /** False when the game ended before the copy could be made. */
  readonly copiedMidGame: boolean;
};

/**
 * Plays the game of this seed: the calls are chosen from the original, and
 * each one is also sent to the copy. The copy is made after a few calls, or
 * at the end when the bots finish the game sooner.
 *
 * @param makeCopy Gives the copy of a session at this time.
 */
export function playWithCopy(
  seed: number,
  makeCopy: (original: GameSession, now: number) => GameSession,
): PlayedWithCopy {
  const original = start(settings, shortSeed(seed));
  let copy: GameSession | null = null;
  let now = START;
  const answers: Record<"original" | "copy", (SessionView | Invalid)[]> = {
    original: [],
    copy: [],
  };
  for (let step = 0; step < MOST_CALLS && !isGameOver(original); step += 1) {
    if (step === CALLS_BEFORE_COPY) {
      copy = makeCopy(original, now);
    }
    const call = nextCall(original, step, now);
    now = call.now;
    answers.original.push(apply(original, call));
    if (copy !== null) {
      answers.copy.push(apply(copy, call));
    }
  }
  assert.ok(isGameOver(original), `the game of the seed ${seed} does not end`);
  const copiedMidGame = copy !== null;
  return {
    original,
    copy: copy ?? makeCopy(original, now),
    answers: {
      copy: answers.copy,
      originalAfterCopy: copiedMidGame
        ? answers.original.slice(CALLS_BEFORE_COPY)
        : [],
    },
    copiedMidGame,
  };
}
