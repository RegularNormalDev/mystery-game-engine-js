// Shared steps of the game-session cases
// (prototype/deliverable4/interaction5/game/game-session).
import { FinalAnswerAction } from "../../src/action/final-answer.ts";
import { GuessAction } from "../../src/action/guess.ts";
import {
  sendMove,
  startGameSession,
  viewFor,
} from "../../src/game/game-session.ts";
import { completeGame } from "../../src/game/game-settings.ts";
import { PlayerStatus } from "../../src/shared/player-status.ts";
import { neverInvalid } from "../../src/shared/verdict.ts";
import type { GameSettings } from "../../src/game/game-settings.ts";
import type { PlayedTurn } from "../../src/match/match.ts";
import type { RandomState } from "../../src/randomness/randomness.ts";
import type { Status } from "../../src/shared/player-status.ts";
import type { ChosenAction } from "../../src/turn/main-turn.ts";
import { lastTurnIn } from "./outcomes.ts";
import { Ask } from "./made-up-actions.ts";
import { AlwaysLowest } from "./random-states.ts";
import type { GameSession, SessionView } from "../../src/game/game-session.ts";

/** Every call is at this time, unless a case says another one. */
export const START = 100;
/** The settings of the cases: the sets and positions of their table. */
export const threePlayers: GameSettings = {
  ...completeGame(["a", "b", "c"]),
  globalSize: 10,
};
export const guess = (move: unknown): ChosenAction => ({
  kind: GuessAction,
  move,
});
export const answer = (move: unknown): ChosenAction => ({
  kind: FinalAnswerAction,
  move,
});
export const ask: ChosenAction = { kind: Ask, move: "m" };

/** A session that starts at time 100. */
export function start(
  settings = threePlayers,
  seed: RandomState = AlwaysLowest,
): GameSession {
  return neverInvalid(startGameSession(settings, START, seed));
}

type Step = readonly [playerId: string, move: unknown, now?: number];

/**
 * Each step is [playerId, move] or [playerId, move, now], on the same session.
 * Every one must be accepted: it gives one view for each step.
 */
export function play<const Steps extends readonly Step[]>(
  session: GameSession,
  ...steps: Steps
): { readonly [Index in keyof Steps]: SessionView } {
  const views = steps.map(([playerId, move, now = START]) =>
    neverInvalid(sendMove(session, playerId, move, now)),
  );
  // eslint-disable-next-line @typescript-eslint/consistent-type-assertions -- map keeps the length of the steps, which its type does not say
  return views as { readonly [Index in keyof Steps]: SessionView };
}

export const viewOf = (
  session: GameSession,
  playerId: string,
  now = START,
): SessionView => neverInvalid(viewFor(session, playerId, now));
export const lastTurn = (view: SessionView): PlayedTurn =>
  lastTurnIn(view.player.playedTurns);
export const statusesIn = (view: SessionView): readonly Status[] =>
  view.player.players.map(({ status }) => status);
export const winnersIn = (view: SessionView): readonly Status[] =>
  statusesIn(view).filter((status) => status === PlayerStatus.Winner);
