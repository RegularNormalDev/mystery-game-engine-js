// The engine's public API. Clients import "mystery-game-engine" and reach the
// engine only through these names; everything else is internal.

// A game: its settings, and the session that plays it (the one door, D86).
export {
  completeGame,
  engineRegistry,
  setSizesOf,
  validateGameSettings,
  validateRegistry,
} from "./game/game-settings.ts";
export {
  exportLog,
  exportSession,
  markAway,
  markPresent,
  pause,
  positionOfPlayer,
  reclaimSeat,
  replaceWithBot,
  restoreSession,
  resume,
  sendMove,
  startGameSession,
  tick,
  viewFor,
} from "./game/game-session.ts";
export { EventType } from "./replay/replay-log.ts";
export { replay, sessionAfterEvent } from "./replay/replay.ts";
export { SeatState } from "./game/seats.ts";
export { createTimeLimits } from "./turn/turn.ts";
export { PlayerStatus } from "./shared/player-status.ts";
export { isInvalid } from "./shared/verdict.ts";

// The main actions a game can have, what a player sends, and what they see.
export {
  FinalAnswerAction,
  FinalAnswerCorrectness,
  FinalAnswerOutcome,
  InvalidFinalAnswer,
  evaluateFinalAnswer,
  outcomeOfFinalAnswer,
} from "./action/final-answer.ts";
export { GuessAction, Hidden } from "./action/guess.ts";
export {
  InvalidResponse,
  ResponseType,
  acceptResponse,
  allowedResponses,
  matchingItems,
} from "./action/guessing-response.ts";

// What a client needs to add its own main action (see action).
export {
  ActionOrigin,
  InvalidMove,
  validateMainAction,
} from "./action/action.ts";

// Sets of items, for the evidence commands of a client.
export {
  SubsetKind,
  createSubset,
  findSubset,
  partitionItemSet,
} from "./item/item-collection.ts";
export { buildGlobalItemSet } from "./item/item-distribution.ts";

// Only for testing: the same game, played with many sizes (D107), and the two
// fixed random states, which a test can give as the seed (D116).
export { ReportStatus, runScale } from "./scale-run/scale-run.ts";
export { AlwaysHighest, AlwaysLowest } from "./randomness/randomness.ts";

// The seed a client gives startGameSession, checked before the game starts.
export { validateSeed } from "./randomness/randomness.ts";

// The types a client needs to name.
export type {
  Action,
  ActionKind,
  ChainedActionKind,
  MainActionKind,
} from "./action/action.ts";
export type { GuessOutcome } from "./action/guess.ts";
export type { Response } from "./action/guessing-response.ts";
export type { GameSession } from "./game/game-session.ts";
export type { SessionView } from "./game/session-view.ts";
export type { GameSettings, PlayerId, Registry } from "./game/game-settings.ts";
export type { ReplayEvent, ReplayLog } from "./replay/replay-log.ts";
export type { SeatView } from "./game/seats.ts";
export type { Snapshot } from "./game/snapshot.ts";
export type { Item, ItemSubset, Partition } from "./item/item-collection.ts";
export type { SetSizes } from "./item/item-distribution.ts";
export type {
  PlayedTurn,
  Player,
  PlayerView,
  SubTurnView,
} from "./match/match.ts";
export type { RandomState } from "./randomness/randomness.ts";
export type {
  ClientMoveFor,
  GameReport,
  SizesToTry,
} from "./scale-run/scale-run.ts";
export type { Status } from "./shared/player-status.ts";
export type { Check, Invalid } from "./shared/verdict.ts";
export type { ChosenAction } from "./turn/main-turn.ts";
export type { TimeLimits, TurnType } from "./turn/turn.ts";
