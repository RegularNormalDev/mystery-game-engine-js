// Spec: prototype/deliverable4/interaction5/game/game-settings
// What a client chooses before a game starts, like Lego blocks (D87): the
// complete game, ready to play, and which settings are refused. This is the only file
// of the Engine that names its main actions and its turn type, so a new one is
// added here and game-session does not change.
import { validateMainAction } from "../action/action.ts";
import { FinalAnswerAction } from "../action/final-answer.ts";
import { GuessAction } from "../action/guess.ts";
import { validateSetSizes } from "../item/item-distribution.ts";
import { hasDuplicate } from "../item/item-collection.ts";
import { VALID, invalid, isInvalid } from "../shared/verdict.ts";
import { SequentialMainTurn } from "../turn/sequential-main-turn.ts";
import { createTimeLimits } from "../turn/turn.ts";
import type { MainActionKind } from "../action/action.ts";
import type { SetSizes } from "../item/item-distribution.ts";
import type { Check } from "../shared/verdict.ts";
import type { TimeLimits, TurnType } from "../turn/turn.ts";

export type GameSettings = {
  /** One for each player of the client, such as a UUID. */
  readonly playerIds: readonly string[];
  /** How many bots play too (D99). */
  readonly botCount: number;
  /** One for each ID, in the same order, or null for random positions. */
  readonly chosenPositions: readonly number[] | null;
  readonly finalAnswerSetSize: number;
  readonly playerSetSize: number;
  /** Null: just enough items for every set. */
  readonly globalSize: number | null;
  /** What a player can pick. */
  readonly mainActions: readonly MainActionKind[];
  /** How the main turns work. */
  readonly turnType: TurnType;
  readonly timeLimits: TimeLimits;
  /**
   * How many main turns the game has at most, or null to play until somebody
   * wins.
   */
  readonly mainTurnLimit: number | null;
  /**
   * Whether the players of the client see all the sets when the game is over.
   */
  readonly showSetsAtEnd: boolean;
};

/**
 * A whole match with every main action of the Engine, "I go, you go", no
 * bots, random positions, no time limit and no limit of main turns. It is the
 * shortest one for now: 2 items for each player and 2 in the Final Answer Set.
 * Any other game changes some blocks of it, on a copy (D98).
 *
 * @example
 * ({ ...completeGame(["a"]), botCount: 3 }); // a whole match against 3 bots
 */
export function completeGame(playerIds: readonly string[]): GameSettings {
  return {
    playerIds: [...playerIds],
    botCount: 0,
    chosenPositions: null,
    finalAnswerSetSize: 2,
    playerSetSize: 2,
    globalSize: null,
    mainActions: [GuessAction, FinalAnswerAction],
    turnType: SequentialMainTurn,
    timeLimits: createTimeLimits(),
    mainTurnLimit: null,
    showSetsAtEnd: false,
  };
}

/**
 * The sizes of the sets of this game. Without a total, nothing is left over.
 *
 * @example
 * setSizesOf(completeGame(["a", "b", "c", "d"])).globalSize; // 10
 */
export function setSizesOf(settings: GameSettings): SetSizes {
  const playerCount = settings.playerIds.length + settings.botCount;
  const { finalAnswerSetSize, playerSetSize } = settings;
  const globalSize =
    settings.globalSize ?? finalAnswerSetSize + playerCount * playerSetSize;
  return { globalSize, finalAnswerSetSize, playerCount, playerSetSize };
}

/**
 * Says whether a game can be played with these settings. The first broken
 * rule gives the reason; nothing is silently fixed. Each rule is checked by
 * the module that owns it.
 *
 * @example
 * validateGameSettings(completeGame(["a"])).reason; // "at least 2 players are needed"
 */
export function validateGameSettings(settings: GameSettings): Check {
  const checks: readonly ((settings: GameSettings) => Check)[] = [
    validatePlayers,
    (checked) => validateSetSizes(setSizesOf(checked)),
    validatePositions,
    (checked) => validateMainActions(checked.mainActions),
    validateTurns,
  ];
  for (const check of checks) {
    const verdict = check(settings);
    if (isInvalid(verdict)) {
      return verdict;
    }
  }
  return VALID;
}

/** How many players there are is checked with the sizes. */
function validatePlayers(settings: GameSettings): Check {
  if (settings.playerIds.length === 0) {
    return invalid("at least one player of the client is needed");
  }
  if (hasDuplicate(settings.playerIds)) {
    return invalid("repeated player ID");
  }
  if (settings.botCount < 0) {
    return invalid("the number of bots must be 0 or more");
  }
  return VALID;
}

/** Null positions are random, so they are always fine. */
function validatePositions(settings: GameSettings): Check {
  const positions = settings.chosenPositions;
  if (positions === null) {
    return VALID;
  }
  if (positions.length !== settings.playerIds.length) {
    return invalid("each player of the client needs a position");
  }
  if (hasDuplicate(positions)) {
    return invalid("repeated position");
  }
  const { playerCount } = setSizesOf(settings);
  if (positions.some((position) => position < 1 || position > playerCount)) {
    return invalid("a position goes from 1 to the number of players");
  }
  return VALID;
}

function validateMainActions(mainActions: readonly MainActionKind[]): Check {
  if (mainActions.length === 0) {
    return invalid("at least one main action is needed");
  }
  return mainActions.map(validateMainAction).find(isInvalid) ?? VALID;
}

/** How the turns work, and that the game can end. */
function validateTurns(settings: GameSettings): Check {
  // The type asks for one, but a client may not have a compiler.
  if (!settings.turnType) {
    return invalid("a turn type is needed");
  }
  const { mainTurn, response } = settings.timeLimits;
  const limits = [mainTurn, response].filter((limit) => limit !== null);
  if (limits.some((limit) => limit <= 0)) {
    return invalid("a time limit must be more than 0");
  }
  return validateEnd(settings);
}

/**
 * Without a limit of main turns, the game goes on until somebody wins, so a
 * main action must be able to end the match.
 */
function validateEnd(settings: GameSettings): Check {
  if (settings.mainTurnLimit === null) {
    const canEnd = settings.mainActions.some((kind) => kind.canEndMatch);
    return canEnd
      ? VALID
      : invalid(
          "without a limit of main turns, some main action must be able to end the match",
        );
  }
  if (settings.mainTurnLimit < 1) {
    return invalid("a game has at least 1 main turn");
  }
  return VALID;
}
