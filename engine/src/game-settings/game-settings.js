// Spec: prototype/deliverable4/interaction3/game-settings
// What a client chooses before a game starts, like Lego blocks (D87): two
// games ready to play, and which settings are refused. This is the only file
// of the Engine that names its main actions and its turn type, so a new one is
// added here and game-session does not change.
import { validateMainAction } from "../action/action.js";
import { FinalAnswerAction } from "../action/final-answer/final-answer.js";
import { GuessAction } from "../action/guess/guess.js";
import { validateSetSizes } from "../item-distribution/item-distribution.js";
import { hasDuplicate } from "../shared/item-collection.js";
import { VALID, invalid, isInvalid } from "../shared/verdict.js";
import { SequentialMainTurn } from "../turn/sequential-main-turn.js";
import { createTimeLimits } from "../turn/turn.js";

/** @typedef {import("../action/action.js").ActionKind} ActionKind */
/** @typedef {import("../item-distribution/item-distribution.js").SetSizes} SetSizes */
/** @typedef {import("../shared/verdict.js").Check} Check */
/** @typedef {import("../turn/turn.js").TimeLimits} TimeLimits */
/** @typedef {import("../turn/turn.js").TurnType} TurnType */
/**
 * @typedef {object} GameSettings
 * @property {string[]} playerIds One for each player of the client, such as a UUID.
 * @property {number} enginePlayers How many positions the Engine plays.
 * @property {number} finalAnswerSetSize
 * @property {number} playerSetSize
 * @property {number | null} globalSize Null: just enough items for every set.
 * @property {ActionKind[]} mainActions What a player can pick.
 * @property {TurnType | null} turnType How the main turns work.
 * @property {TimeLimits} timeLimits
 * @property {"Main" | "Chained" | null} isolatedRole Null in a whole match.
 */

/** What the client does in an isolated game. */
export const IsolatedRole = Object.freeze({
  Main: "Main",
  Chained: "Chained",
});

/**
 * A whole match with every main action of the Engine, "I go, you go" and no
 * time limit. It is the shortest one for now: 2 items for each player and 2
 * in the Final Answer Set. Any block can be changed on a copy.
 *
 * @example
 * ({ ...completeGame(["a", "b"]), finalAnswerSetSize: 3 });
 *
 * @param {string[]} playerIds
 * @returns {GameSettings}
 */
export function completeGame(playerIds) {
  return {
    playerIds: [...playerIds],
    enginePlayers: 0,
    finalAnswerSetSize: 2,
    playerSetSize: 2,
    globalSize: null,
    mainActions: [GuessAction, FinalAnswerAction],
    turnType: SequentialMainTurn,
    timeLimits: createTimeLimits(),
    isolatedRole: null,
  };
}

/**
 * One main action on its own (D95), with the smallest sizes: the client plays
 * one position and the Engine the other.
 *
 * @example
 * isolatedGame("a", GuessAction, IsolatedRole.Chained).enginePlayers; // 1
 *
 * @param {string} playerId
 * @param {ActionKind} mainAction
 * @param {"Main" | "Chained"} role
 * @returns {GameSettings}
 */
export function isolatedGame(playerId, mainAction, role) {
  return {
    ...completeGame([playerId]),
    enginePlayers: 1,
    finalAnswerSetSize: 1,
    playerSetSize: 1,
    mainActions: [mainAction],
    isolatedRole: role,
  };
}

/**
 * The sizes of the sets of this game. Without a total, nothing is left over.
 *
 * @example
 * setSizesOf(completeGame(["a", "b", "c", "d"])).globalSize; // 10
 *
 * @param {GameSettings} settings
 * @returns {SetSizes}
 */
export function setSizesOf(settings) {
  const playerCount = settings.playerIds.length + settings.enginePlayers;
  const { finalAnswerSetSize, playerSetSize } = settings;
  const globalSize =
    settings.globalSize ?? finalAnswerSetSize + playerCount * playerSetSize;
  return { globalSize, finalAnswerSetSize, playerCount, playerSetSize };
}

/**
 * Says whether a game can be played with these settings. The first broken
 * rule gives the reason; nothing is silently fixed.
 *
 * @example
 * validateGameSettings(completeGame(["a"])).reason; // "at least 2 players are needed"
 *
 * @param {GameSettings} settings
 * @returns {Check}
 */
export function validateGameSettings(settings) {
  const verdict = validateBlocks(settings);
  if (isInvalid(verdict)) {
    return verdict;
  }
  if (settings.isolatedRole === null) {
    return validateWholeMatch(settings);
  }
  return validateIsolatedGame(settings);
}

/**
 * What every game needs. Each rule is checked by the module that owns it.
 *
 * @param {GameSettings} settings
 * @returns {Check}
 */
function validateBlocks(settings) {
  const checks = [validatePlayersAndSizes, validateMainActions, validateTurn];
  for (const check of checks) {
    const verdict = check(settings);
    if (isInvalid(verdict)) {
      return verdict;
    }
  }
  return VALID;
}

/**
 * @param {GameSettings} settings
 * @returns {Check}
 */
function validatePlayersAndSizes(settings) {
  if (hasDuplicate(settings.playerIds)) {
    return invalid("repeated player ID");
  }
  return validateSetSizes(setSizesOf(settings));
}

/**
 * @param {GameSettings} settings
 * @returns {Check}
 */
function validateMainActions(settings) {
  if (settings.mainActions.length === 0) {
    return invalid("at least one main action is needed");
  }
  const verdicts = settings.mainActions.map(validateMainAction);
  return verdicts.find(isInvalid) ?? VALID;
}

/**
 * @param {GameSettings} settings
 * @returns {Check}
 */
function validateTurn(settings) {
  if (!settings.turnType) {
    return invalid("a turn type is needed");
  }
  const { mainTurn, response } = settings.timeLimits;
  const limits = [mainTurn, response].filter((limit) => limit !== null);
  if (limits.some((limit) => limit <= 0)) {
    return invalid("a time limit must be more than 0");
  }
  return VALID;
}

/**
 * Every player sends their own moves, and somebody must be able to win (D96).
 *
 * @param {GameSettings} settings
 * @returns {Check}
 */
function validateWholeMatch(settings) {
  if (settings.enginePlayers !== 0) {
    return invalid("the Engine only plays in an isolated game");
  }
  if (!settings.mainActions.some((kind) => kind.canEndMatch)) {
    return invalid("no main action can end the match");
  }
  return VALID;
}

/**
 * One player of the client and one main action. It ends after one main turn,
 * so the action does not have to be able to end a match.
 *
 * @param {GameSettings} settings
 * @returns {Check}
 */
function validateIsolatedGame(settings) {
  if (settings.playerIds.length !== 1) {
    return invalid("an isolated game has one player of the client");
  }
  if (settings.mainActions.length !== 1) {
    return invalid("an isolated game has one main action");
  }
  const [mainAction] = settings.mainActions;
  if (settings.isolatedRole === IsolatedRole.Chained && !mainAction.requires) {
    return invalid("this main action requires no chained action");
  }
  return VALID;
}
