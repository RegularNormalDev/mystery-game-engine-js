// The engine's public API. Clients import "mystery-game-engine" and reach the
// engine only through these names; everything else is internal.

// A game: its settings, and the session that plays it (the one door, D86).
export {
  completeGame,
  setSizesOf,
  validateGameSettings,
} from "./game/game-settings.js";
export {
  positionOfPlayer,
  sendMove,
  startGameSession,
  viewFor,
} from "./game/game-session.js";
export { createTimeLimits } from "./turn/turn.js";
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
} from "./action/final-answer.js";
export { GuessAction, Hidden } from "./action/guess.js";
export {
  InvalidResponse,
  ResponseType,
  acceptResponse,
  allowedResponses,
  matchingItems,
} from "./action/guessing-response.js";

// What a client needs to add its own main action (see action).
export {
  ActionOrigin,
  InvalidMove,
  validateMainAction,
} from "./action/action.js";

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
export { ReportStatus, runScale } from "./scale-run/scale-run.js";
export { AlwaysHighest, AlwaysLowest } from "./randomness/randomness.ts";

// The seed a client gives startGameSession, checked before the game starts.
export { validateSeed } from "./randomness/randomness.ts";
