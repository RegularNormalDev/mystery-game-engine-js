// Whole games played beside a copy of the session, for the cases C and E9
// (prototype/deliverable5/interaction4/game/game-session).
import assert from "node:assert/strict";

import {
  markAway,
  markPresent,
  pause,
  positionOfPlayer,
  reclaimSeat,
  replaceWithBot,
  resume,
  sendMove,
  tick,
  viewFor,
} from "../../src/game/game-session.ts";
import { isGameOver } from "../../src/game/session-view.ts";
import { completeGame } from "../../src/game/game-settings.ts";
import { createTimeLimits } from "../../src/turn/turn.ts";
import { shortSeed } from "./random-states.ts";
import { START, answer, guess, start, viewOf } from "./sessions.ts";
import { randomValueOf } from "../../src/randomness/randomness.ts";
import { entryAt } from "../../src/shared/entry-at.ts";
import type { GameSettings, PlayerId } from "../../src/game/game-settings.ts";
import type { GameSession } from "../../src/game/game-session.ts";

/** The settings of these games: 2 players of the client and 2 bots. */
export const settings = {
  ...completeGame(["a", "b"]),
  botCount: 2,
  timeLimits: createTimeLimits(30, 10),
};
export const GAMES = 150;
/** The session is copied after this many calls. */
export const CALLS_BEFORE_COPY = 3;
/** Far more than a game needs: a game that never ends fails the case. */
export const MOST_CALLS = 500;

/** One call of the client, which can be sent to the original and to the copy. */
type Call = {
  readonly now: number;
  readonly send: (session: GameSession) => unknown;
};
/** Chooses the next call from what the original shows. */
type NextCall = (session: GameSession, step: number, now: number) => Call;

const isAt = (session: GameSession, playerId: PlayerId, position?: number) =>
  positionOfPlayer(session, playerId) === position;

/**
 * Every fourth call comes late, so the time runs out, and only asks for a
 * view. At every other one, whoever must act sends an allowed move, a guess of
 * the first items, or now and then a Final Answer of them.
 */
export function nextCall(
  session: GameSession,
  step: number,
  now: number,
): Call {
  if (step % 4 === 3) {
    const late = now + 40;
    return { now: late, send: (each) => viewFor(each, "a", late) };
  }
  const [acting] = viewOf(session, "a", now).positionsToAct;
  const { playerIds } = session.settings;
  const playerId = playerIds.find((id) => isAt(session, id, acting)) ?? "a";
  const { player } = viewOf(session, playerId, now);
  const firstItems = player.globalItemSet.slice(0, player.finalAnswerSetSize);
  const mainMove = step % 7 === 6 ? answer(firstItems) : guess(firstItems);
  const move = player.allowedMoves?.[0] ?? mainMove;
  return {
    now: now + 1,
    send: (each) => sendMove(each, playerId, move, now + 1),
  };
}

const seatCalls = [markAway, markPresent, replaceWithBot, reclaimSeat];
const timeCalls = [pause, resume, tick];

/**
 * The same calls, and between them the four seat calls, pause, resume and a
 * late tick, in an order that depends only on the seed. Some are refused.
 */
export function nextCallWithSeats(seed: number): NextCall {
  return (session, step, now) => {
    const value = randomValueOf({ seed: shortSeed(seed), counter: step });
    const seatCall = seatCalls[value % 12];
    const timeCall = timeCalls[(value % 12) - seatCalls.length];
    const callTime = timeCall === tick ? now + 40 : now;
    const playerId = entryAt(
      session.settings.playerIds,
      Math.floor(value / 12) % session.settings.playerIds.length,
    );
    if (seatCall) {
      return { now, send: (each) => seatCall(each, playerId, now) };
    }
    return timeCall
      ? { now: callTime, send: (each) => timeCall(each, callTime) }
      : nextCall(session, step, now);
  };
}

type Answers = readonly unknown[];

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
 * @param game What is played, and how the client calls it.
 */
export function playWithCopy(
  seed: number,
  makeCopy: (original: GameSession, now: number) => GameSession,
  game: { settings: GameSettings; nextCall: NextCall } = { settings, nextCall },
): PlayedWithCopy {
  const original = start(game.settings, shortSeed(seed));
  let copy: GameSession | null = null;
  let now = START;
  const answers: Record<"original" | "copy", unknown[]> = {
    original: [],
    copy: [],
  };
  for (let step = 0; step < MOST_CALLS && !isGameOver(original); step += 1) {
    if (step === CALLS_BEFORE_COPY) {
      copy = makeCopy(original, now);
    }
    const call = game.nextCall(original, step, now);
    now = call.now;
    answers.original.push(call.send(original));
    if (copy !== null) {
      answers.copy.push(call.send(copy));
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
