// Spec: prototype/deliverable4/interaction1/config/isolated-config, final answer flow
// Builds and runs one match. It holds no game rules of its own.
import { invalidResult, scenarioResult } from "./isolated-config-common.js";
import {
  buildGlobalItemSet,
  drawFinalAnswerSet,
  validateCommonSizes,
} from "../item-distribution.js";
import { InvalidFinalAnswer } from "../../action/final-answer/final-answer.js";
import {
  SubsetKind,
  findSubset,
  partitionItemSet,
} from "../../shared/item-collection.js";
import { pickRandomItems } from "../../shared/randomness.js";
import {
  PlayerStatus,
  isMatchOver,
  playFinalAnswerTurn,
  startMatch,
} from "../../turn/turn-flow.js";
import { firstBrokenRule, isInvalid } from "../../shared/verdict.js";

/** @typedef {import("../../shared/item-collection.js").Item} Item */
/** @typedef {import("../../shared/item-collection.js").Partition} Partition */
/** @typedef {import("../../shared/randomness.js").RandomInteger} RandomInteger */
/** @typedef {import("../../turn/turn-flow.js").Match} Match */
/** @typedef {import("./isolated-config-common.js").ScenarioResult} ScenarioResult */
/** @typedef {import("../../shared/verdict.js").Check} ConfigCheck */
/** @typedef {(finalAnswerSet: Item[]) => Item[]} ClientAnswer */
/**
 * @typedef {object} FinalAnswerConfig
 * @property {"FinalAnswer"} flow
 * @property {number} globalSize
 * @property {number} playerCount
 * @property {number} finalAnswerSetSize Items in the Final Answer Set.
 * @property {ClientAnswer} clientAnswerFor The answer of position 1.
 */

/** @type {import("../../shared/verdict.js").Rule[]} */
const finalAnswerRules = [
  [
    (config) => config.finalAnswerSetSize >= config.globalSize,
    "subset must be smaller than the global item set",
  ],
];

/**
 * Says whether a match can be run with these sizes.
 *
 * @example
 * validateFinalAnswerConfig({ globalSize: 5, finalAnswerSetSize: 5, playerCount: 2 })
 *   .status; // "Invalid"
 *
 * @param {Omit<FinalAnswerConfig, "flow" | "clientAnswerFor">} config
 * @returns {ConfigCheck}
 */
export function validateFinalAnswerConfig(config) {
  const common = validateCommonSizes(config);
  if (isInvalid(common)) {
    return common;
  }
  return firstBrokenRule(config, finalAnswerRules);
}

/**
 * Plays one match: the client at position 1, random opponents after it.
 *
 * @example
 * runFinalAnswerScenario(config, (low) => low).winnerPosition;
 *
 * @param {FinalAnswerConfig} config
 * @param {RandomInteger} randomInteger
 * @returns {ScenarioResult} Invalid configs and client answers included.
 */
export function runFinalAnswerScenario(config, randomInteger) {
  const check = validateFinalAnswerConfig(config);
  if (isInvalid(check)) {
    return invalidResult(check.reason);
  }
  const globalItemSet = buildGlobalItemSet(config.globalSize);
  const partition = partitionWithFinalAnswerSet(
    globalItemSet,
    config,
    randomInteger,
  );
  const draw = finalAnswerDrawer(globalItemSet, config, randomInteger);
  const played = playClientFinalAnswerTurn(partition, config);
  if (played.reason !== null) {
    return invalidResult(played.reason);
  }
  const match = playOpponentFinalAnswerTurns(played.match, partition, draw);
  return completedFinalAnswerMatch(match, partition);
}

/**
 * @param {Item[]} globalItemSet
 * @param {FinalAnswerConfig} config
 * @param {RandomInteger} randomInteger
 * @returns {() => Item[]} Each call draws a new random answer.
 */
function finalAnswerDrawer(globalItemSet, config, randomInteger) {
  return () =>
    pickRandomItems(globalItemSet, config.finalAnswerSetSize, randomInteger);
}

/**
 * Never Invalid: the config was validated.
 *
 * @param {Item[]} globalItemSet
 * @param {FinalAnswerConfig} config
 * @param {RandomInteger} randomInteger
 * @returns {Partition} It holds the Final Answer Set only.
 */
function partitionWithFinalAnswerSet(globalItemSet, config, randomInteger) {
  const finalAnswerSet = drawFinalAnswerSet(
    globalItemSet,
    config.finalAnswerSetSize,
    randomInteger,
  );
  return partitionItemSet(globalItemSet, [finalAnswerSet]);
}

/**
 * Starts the match and plays its first turn. Position 1 is the client, and the
 * only player whose answer can be invalid.
 *
 * @param {Partition} partition
 * @param {FinalAnswerConfig} config
 * @returns {{ match: Match, reason: null } | { match: null, reason: string }}
 *   The match after the answer, or why the answer cannot be judged.
 */
function playClientFinalAnswerTurn(partition, config) {
  const { items } = findSubset(partition, SubsetKind.FinalAnswerSet);
  const match = startMatch(config.playerCount);
  try {
    const answer = config.clientAnswerFor([...items]);
    return {
      match: playFinalAnswerTurn(match, partition, answer),
      reason: null,
    };
  } catch (error) {
    if (!(error instanceof InvalidFinalAnswer)) {
      throw error;
    }
    return { match: null, reason: error.reason };
  }
}

/**
 * @param {Match} match Not changed.
 * @param {Partition} partition
 * @param {() => Item[]} drawAnswer
 * @returns {Match} The match once it is over.
 */
function playOpponentFinalAnswerTurns(match, partition, drawAnswer) {
  let current = match;
  while (!isMatchOver(current)) {
    current = playFinalAnswerTurn(current, partition, drawAnswer());
  }
  return current;
}

/**
 * @param {Match} match
 * @param {Partition} partition
 * @returns {ScenarioResult}
 */
function completedFinalAnswerMatch(match, partition) {
  const winner = match.players.find(
    (player) => player.status === PlayerStatus.Winner,
  );
  return scenarioResult({
    partition,
    clientStatus: match.players[0].status,
    winnerPosition: winner.position,
  });
}
