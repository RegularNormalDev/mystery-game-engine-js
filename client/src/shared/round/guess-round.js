// What the flows with a guess have in common: their menu settings, and what
// is printed about the guess and its responses, from what the engine shows.
import { Hidden } from "mystery-game-engine";

import {
  DEBUG_FIELD,
  FINAL_ANSWER_SET_FIELD,
  GLOBAL_FIELD,
  PLAYER_SET_FIELD,
  PLAYERS_FIELD,
  SEED_FIELD,
} from "../menu/flow-screen.js";
import { guessSteps, printParagraph, printReport } from "./turn-report.js";
import { formatItems } from "../view/formatting.js";
import { text } from "../view/texts.js";

/** @typedef {{ subsets: { ownerPosition: number | null, items: number[] }[], remainingItemSet: number[] }} RoundSets */
/** @typedef {{ skippedBy: number[], shownBy: number | null, shownItem: number | string | null }} GuessOutcome */
/** @typedef {import("./session-round.js").SessionView} SessionView */

/** The sizes a flow with a guess offers in the menu. */
export const ROUND_SIZE_FIELDS = [
  GLOBAL_FIELD,
  PLAYERS_FIELD,
  FINAL_ANSWER_SET_FIELD,
  PLAYER_SET_FIELD,
];

/** The menu settings of a flow with a guess. */
export const GUESS_ROUND_FIELDS = [
  ...ROUND_SIZE_FIELDS,
  SEED_FIELD,
  DEBUG_FIELD,
];

/**
 * Prints the Global Item Set and the client's own set, the only one they see.
 *
 * @example
 * announceOwnSet(view, terminal);
 *
 * @param {SessionView} view
 * @param {import("../../program/commands.js").Terminal} terminal
 */
export function announceOwnSet({ player }, terminal) {
  const all = formatItems(player.globalItemSet);
  terminal.print(text("play.globalItemSet", { items: all }));
  terminal.print(
    text("play.youArePlayer", {
      position: player.position,
      players: player.players.length,
      own: formatItems(player.playerSet),
    }),
  );
}

/**
 * Who skipped, and who showed what, in the order they responded, as the
 * client may know it.
 *
 * @example
 * formatResponses({ skippedBy: [2], shownBy: 3, shownItem: 7 });
 * // ["Player 2 skips", "Player 3 shows 7"]
 *
 * @param {GuessOutcome} outcome
 * @returns {string[]}
 */
export function formatResponses({ skippedBy, shownBy, shownItem }) {
  const skips = skippedBy.map((position) =>
    text("play.playerSkips", { position }),
  );
  if (shownBy === null) {
    return skips;
  }
  const key =
    shownItem === Hidden
      ? "guessingResponse.playerShowsHidden"
      : "play.playerShows";
  return [...skips, text(key, { position: shownBy, item: shownItem })];
}

/**
 * What is to be guessed, what each player holds and what was not distributed.
 *
 * @example
 * formatSets(partition); // ["Final Answer Set: 5", "Player 1 set: 3 7", ..., "Remaining Item Set: 2"]
 *
 * @param {RoundSets} partition Its first subset is the Final Answer Set.
 * @returns {string[]}
 */
export function formatSets(partition) {
  const [finalAnswerSet, ...playerSets] = partition.subsets;
  const finalAnswer = text("finalAnswer.answerSet", {
    items: formatItems(finalAnswerSet.items),
  });
  const held = playerSets.map(({ ownerPosition, items }) =>
    text("play.playerSet", {
      position: ownerPosition,
      items: formatItems(items),
    }),
  );
  const remaining = formatItems(partition.remainingItemSet);
  return [finalAnswer, ...held, text("play.remaining", { items: remaining })];
}

/**
 * @example
 * formatShown(2, 7); // "Shown: 7 by player 2"
 *
 * @param {number | null} shownBy Null when everyone skipped.
 * @param {number | string | null} shownItem Hidden when the client may not know it.
 * @returns {string}
 */
export function formatShown(shownBy, shownItem) {
  if (shownBy === null) {
    return text("play.shownNothing");
  }
  if (shownItem === Hidden) {
    return text("guessingResponse.shownHidden", { player: shownBy });
  }
  return text("play.shown", { item: shownItem, player: shownBy });
}

/**
 * Before the guess is answered, `announce` prints what the client knows; once
 * the main turn is finished, every response, as the client may know it.
 *
 * @example
 * await showGuessRound(view, context, () => announceOwnSet(view, terminal));
 *
 * @param {SessionView} view
 * @param {import("../../program/commands.js").CommandContext} context
 * @param {() => void} announce
 * @returns {Promise<void>}
 */
export async function showGuessRound(view, context, announce) {
  const [turn] = view.player.playedTurns;
  if (turn === undefined) {
    announce();
    return;
  }
  const line = formatResponses(turn.outcome).join("\n");
  const steps = guessSteps(turn.outcome, view.player.position);
  await printReport({ line, head: null, steps }, context);
}

/**
 * The sets of the bots stay hidden until here, and the shown item too unless
 * the client may know it.
 *
 * @example
 * await reportGuessRoundEnd(lastView, context);
 *
 * @param {SessionView} view The last one: the game is over, with its sets.
 * @param {import("../../program/commands.js").CommandContext} context
 */
export async function reportGuessRoundEnd(view, context) {
  const { shownBy, shownItem } = view.player.playedTurns[0].outcome;
  const shown = formatShown(shownBy, shownItem);
  await printParagraph([...formatSets(view.partition), shown], context);
  context.debugLog("play.end", { shownBy, shownItem });
}
