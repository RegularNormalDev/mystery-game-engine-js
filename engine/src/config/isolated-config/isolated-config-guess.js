// Spec: prototype/deliverable4/interaction3/config/isolated-config, both guess flows
// Plays one guess: in one flow the client responds to it, in the other the
// client makes it. It holds no game rules of its own.
import { invalidResult, scenarioResult } from "./isolated-config-common.js";
import {
  distributeItems,
  validateSetSizes,
} from "../../item-distribution/item-distribution.js";
import {
  GuessAction,
  InvalidGuess,
  acceptGuess,
  guessOutcomeSeenBy,
  outcomeOfGuess,
} from "../../action/guess/guess.js";
import { InvalidResponse } from "../../action/guessing-response/guessing-response.js";
import { requiredActions, startMainAction } from "../../action/action.js";
import { SubsetKind, findSubset } from "../../shared/item-collection.js";
import { pickRandomItems } from "../../shared/randomness.js";
import { isInvalid } from "../../shared/verdict.js";
import { positionsAfter } from "../../turn/sequential-main-turn.js";
import {
  currentActor,
  isSubTurnOver,
  playChainedAction,
  randomChainedMove,
  startSubTurn,
} from "../../turn/sub-turn.js";

/** @typedef {import("../../shared/item-collection.js").Item} Item */
/** @typedef {import("../../shared/item-collection.js").Partition} Partition */
/** @typedef {import("../../shared/randomness.js").RandomInteger} RandomInteger */
/** @typedef {import("../../action/guessing-response/guessing-response.js").Response} Response */
/** @typedef {import("./isolated-config-common.js").ScenarioResult} ScenarioResult */
/** @typedef {import("../../item-distribution/item-distribution.js").SetSizes} SetSizes */
/** @typedef {import("../../turn/sub-turn.js").SubTurn} SubTurn */
/** @typedef {(playerSet: Item[], guess: Item[]) => Response} ClientResponse */
/** @typedef {(partition: Partition) => Item[]} ClientGuess */
/** @typedef {SetSizes & { flow: "GuessingResponse", clientResponseFor: ClientResponse }} GuessingResponseConfig */
/** @typedef {SetSizes & { flow: "Guess", clientGuessFor: ClientGuess }} GuessConfig */

// Position 1 always guesses. In the guessing response flow the client is
// position 2, so it is always asked first.
const GUESSER_POSITION = 1;
const CLIENT_RESPONDER_POSITION = 2;

/**
 * Position 1 guesses random items and the client responds as position 2.
 *
 * @example
 * runGuessingResponseScenario(config, (low) => low).outcome.shownBy;
 *
 * @param {GuessingResponseConfig} config
 * @param {RandomInteger} randomInteger
 * @returns {ScenarioResult} Invalid configs and client responses included.
 */
export function runGuessingResponseScenario(config, randomInteger) {
  const automaticGuess = (partition) =>
    pickRandomItems(
      partition.globalItemSet,
      config.finalAnswerSetSize,
      randomInteger,
    );
  return runGuessFlow(config, automaticGuess, randomInteger);
}

/**
 * The client guesses as position 1. It receives every set, so a test can aim
 * its guess.
 *
 * @example
 * runGuessScenario(config, (low) => low).outcome.shownBy;
 *
 * @param {GuessConfig} config
 * @param {RandomInteger} randomInteger
 * @returns {ScenarioResult} Invalid configs and client guesses included.
 */
export function runGuessScenario(config, randomInteger) {
  const clientGuess = (partition) =>
    config.clientGuessFor(structuredClone(partition));
  return runGuessFlow(config, clientGuess, randomInteger);
}

/**
 * The steps both flows share.
 *
 * @param {GuessingResponseConfig | GuessConfig} config
 * @param {(partition: Partition) => Item[]} makeGuess
 * @param {RandomInteger} randomInteger
 * @returns {ScenarioResult}
 */
function runGuessFlow(config, makeGuess, randomInteger) {
  const check = validateSetSizes(config);
  if (isInvalid(check)) {
    return invalidResult(check.reason);
  }
  const partition = distributeItems(config, randomInteger);
  const guess = makeGuess(partition);
  try {
    const outcome = playGuess(config, partition, guess, randomInteger);
    return completedGuess(config, partition, outcome);
  } catch (error) {
    return refusedMove(error);
  }
}

/**
 * @param {GuessingResponseConfig | GuessConfig} config
 * @param {Partition} partition
 * @param {Item[]} guess
 * @param {RandomInteger} randomInteger
 * @returns {import("../../action/guess/guess.js").GuessOutcome}
 * @throws {InvalidGuess | InvalidResponse} For a move the rules do not allow.
 */
function playGuess(config, partition, guess, randomInteger) {
  const guessAction = startMainAction(GuessAction, GUESSER_POSITION, false);
  const accepted = acceptGuess(partition, guess);
  const positions = positionsAfter(GUESSER_POSITION, config.playerCount);
  const required = requiredActions(guessAction, positions);
  const subTurn = startSubTurn(guessAction, accepted, required);
  const finished = playResponses(subTurn, config, partition, randomInteger);
  return outcomeOfGuess(guessAction, guess, finished.required, finished.moves);
}

/**
 * @param {SubTurn} subTurn Not changed.
 * @param {GuessingResponseConfig | GuessConfig} config
 * @param {Partition} partition
 * @param {RandomInteger} randomInteger
 * @returns {SubTurn} The sub turn once it is over.
 * @throws {InvalidResponse} When the client's response is refused.
 */
function playResponses(subTurn, config, partition, randomInteger) {
  let current = subTurn;
  while (!isSubTurnOver(current)) {
    const response = nextResponse(current, config, partition, randomInteger);
    current = playChainedAction(current, partition, response);
  }
  return current;
}

/**
 * @param {SubTurn} subTurn
 * @param {GuessingResponseConfig | GuessConfig} config
 * @param {Partition} partition
 * @param {RandomInteger} randomInteger
 * @returns {Response} From the client, or at random from an opponent.
 */
function nextResponse(subTurn, config, partition, randomInteger) {
  const position = currentActor(subTurn);
  const isClient =
    config.flow === "GuessingResponse" &&
    position === CLIENT_RESPONDER_POSITION;
  if (!isClient) {
    return randomChainedMove(subTurn, partition, randomInteger);
  }
  const { items } = findSubset(partition, SubsetKind.PlayerSet, position);
  return config.clientResponseFor([...items], [...subTurn.mainMove]);
}

/**
 * @param {GuessingResponseConfig | GuessConfig} config
 * @param {Partition} partition
 * @param {import("../../action/guess/guess.js").GuessOutcome} outcome
 * @returns {ScenarioResult}
 */
function completedGuess(config, partition, outcome) {
  const seenBy = Array.from({ length: config.playerCount }, (_, index) =>
    guessOutcomeSeenBy(outcome, index + 1),
  );
  return scenarioResult({ partition, outcome, seenBy });
}

/**
 * @param {unknown} error
 * @returns {ScenarioResult}
 * @throws {unknown} Anything that is not a refused move of the client.
 */
function refusedMove(error) {
  if (error instanceof InvalidGuess || error instanceof InvalidResponse) {
    return invalidResult(error.reason);
  }
  throw error;
}
