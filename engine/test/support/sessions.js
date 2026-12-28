// Shared steps of the game-session cases
// (prototype/deliverable4/interaction5/game/game-session).
import { FinalAnswerAction } from "../../src/action/final-answer.js";
import { GuessAction } from "../../src/action/guess.js";
import {
  sendMove,
  startGameSession,
  viewFor,
} from "../../src/game/game-session.js";
import { completeGame } from "../../src/game/game-settings.js";
import { PlayerStatus } from "../../src/shared/player-status.ts";
import { Ask } from "./made-up-actions.js";
import { AlwaysLowest } from "./random-states.ts";

/** Every call is at this time, unless a case says another one. */
export const START = 100;
/** The settings of the cases: the sets and positions of their table. */
export const threePlayers = {
  ...completeGame(["a", "b", "c"]),
  globalSize: 10,
};
export const guess = (move) => ({ kind: GuessAction, move });
export const answer = (move) => ({ kind: FinalAnswerAction, move });
export const ask = { kind: Ask, move: "m" };

/** A session that starts at time 100. */
export function start(settings = threePlayers, seed = AlwaysLowest) {
  return startGameSession(settings, START, seed);
}

/** Each step is [playerId, move] or [playerId, move, now], on the same session. */
export function play(session, ...steps) {
  return steps.map(([playerId, move, now = START]) =>
    sendMove(session, playerId, move, now),
  );
}

export const viewOf = (session, playerId, now = START) =>
  viewFor(session, playerId, now);
export const lastTurn = (view) => view.player.playedTurns.at(-1);
export const statusesIn = (view) =>
  view.player.players.map(({ status }) => status);
export const winnersIn = (view) =>
  statusesIn(view).filter((status) => status === PlayerStatus.Winner);
