// What the flows with a guess have in common: their menu settings, and what
// is printed about the guess and its responses, from what the engine shows.
import { Hidden } from "mystery-game-engine";

import {
  DEBUG_FIELD,
  GLOBAL_FIELD,
  PLAYERS_FIELD,
  SEED_FIELD,
} from "../menu/flow-screen.js";
import { formatItems } from "../formatting.js";
import { text } from "../texts.js";

/** @typedef {{ subsets: { ownerPosition: number | null, items: number[] }[], remainingItemSet: number[] }} RoundSets */
/** @typedef {{ skippedBy: number[], shownBy: number | null, shownItem: number | string | null }} GuessOutcome */
/** @typedef {import("./session-round.js").SessionView} SessionView */

/** The menu settings of a flow with a guess. */
export const GUESS_ROUND_FIELDS = [
  GLOBAL_FIELD,
  PLAYERS_FIELD,
  {
    name: "final-answer-set",
    label: text("vocabulary.finalAnswerSet"),
    min: 0,
  },
  { name: "player-set", label: text("vocabulary.playerSet"), min: 0 },
  SEED_FIELD,
  DEBUG_FIELD,
];

/**
 * Prints the Global Item Set and the client's own set, the only one they see.
 *
 * @example
 * announceOwnSet(view, "guess.youArePlayer", terminal);
 *
 * @param {SessionView} view
 * @param {string} key The sentence that says which player they are.
 * @param {import("../../commands.js").Terminal} terminal
 */
export function announceOwnSet({ player }, key, terminal) {
  const all = formatItems(player.globalItemSet);
  terminal.print(text("play.globalItemSet", { items: all }));
  terminal.print(
    text(key, {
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
 * showGuessRound(view, terminal, () => announceOwnSet(view, key, terminal));
 *
 * @param {SessionView} view
 * @param {import("../../commands.js").Terminal} terminal
 * @param {() => void} announce
 */
export function showGuessRound(view, terminal, announce) {
  const [turn] = view.player.playedTurns;
  if (turn === undefined) {
    announce();
    return;
  }
  formatResponses(turn.outcome).forEach((line) => terminal.print(line));
}

/**
 * The sets of the bots stay hidden until here, and the shown item too unless
 * the client may know it.
 *
 * @example
 * reportGuessRoundEnd(lastView, context);
 *
 * @param {SessionView} view The last one: the game is over, with its sets.
 * @param {import("../../commands.js").CommandContext} context
 */
export function reportGuessRoundEnd(view, { terminal, debugLog }) {
  const { shownBy, shownItem } = view.player.playedTurns[0].outcome;
  terminal.print(formatSets(view.partition).join("\n"));
  terminal.print(formatShown(shownBy, shownItem));
  debugLog("play.end", { shownBy, shownItem });
}
