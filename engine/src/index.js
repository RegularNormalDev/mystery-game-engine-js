// The engine's public API. Clients import "mystery-game-engine" and reach the
// engine only through these names; everything else is internal.

// A game: its settings, and the session that plays it (the one door, D86).
export {
  IsolatedRole,
  completeGame,
  isolatedGame,
  setSizesOf,
  validateGameSettings,
} from "./game-settings/game-settings.js";
export {
  positionOfPlayer,
  sendMove,
  startGameSession,
  viewFor,
} from "./game-session/game-session.js";

// Final answer: judge one answer.
export {
  FinalAnswerAction,
  FinalAnswerOutcome,
  FinalAnswerCorrectness,
  InvalidFinalAnswer,
  evaluateFinalAnswer,
  outcomeOfFinalAnswer,
} from "./action/final-answer/final-answer.js";

// Guess and guessing response: what may be asked, responded to and known.
export {
  GuessAction,
  Hidden,
  InvalidGuess,
  acceptGuess,
  guessOutcomeSeenBy,
  outcomeOfGuess,
} from "./action/guess/guess.js";
export {
  InvalidResponse,
  ResponseType,
  acceptResponse,
  allowedResponses,
  matchingItems,
} from "./action/guessing-response/guessing-response.js";

// A match, its turns, and the sub turn of a main action.
export { PlayerStatus } from "./shared/player-status.js";
export {
  availableMainActions,
  currentPlayer,
  drawPositions,
  isMatchOver,
  matchSeenBy,
  startMatch,
} from "./match/match.js";
export {
  InvalidActor,
  createTimeLimits,
  currentTimeLimit,
  positionsToAct,
  runOutOfTime,
  submitMove,
} from "./turn/turn.js";
export {
  SequentialMainTurn,
  positionsAfter,
} from "./turn/sequential-main-turn.js";
export { InvalidMainAction } from "./turn/main-turn.js";
export {
  currentActor,
  isSubTurnOver,
  playChainedAction,
  randomChainedMove,
  startSubTurn,
} from "./turn/sub-turn.js";

// Sets of items and random picks.
export {
  InvalidMove,
  requiredActions,
  startMainAction,
  validateMainAction,
} from "./action/action.js";
export {
  SubsetKind,
  createSubset,
  findSubset,
  partitionItemSet,
} from "./shared/item-collection.js";
export { isInvalid } from "./shared/verdict.js";
export { pickRandomItems } from "./shared/randomness.js";
export {
  buildGlobalItemSet,
  distributeItems,
  validateSetSizes,
} from "./item-distribution/item-distribution.js";

// Scenarios, for testing: one flow on its own, or whole matches.
export { ScenarioStatus } from "./config/scenario-status.js";
export {
  Flow,
  runFinalAnswerScale,
  runGuessScale,
  runGuessingResponseScale,
  runScenario,
  validateFinalAnswerConfig,
} from "./config/isolated-config/isolated-config.js";
export {
  randomOpponentAction,
  runMatchScale,
  runMatchScenario,
} from "./config/connected-config.js";
