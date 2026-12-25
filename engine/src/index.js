// The engine's public API. Clients import "mystery-game-engine" and reach the
// engine only through these names; everything else is internal.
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
export { requiredActions, startMainAction } from "./action/action.js";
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
} from "./config/item-distribution.js";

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
