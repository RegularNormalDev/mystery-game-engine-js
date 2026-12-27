// How a finished turn is printed. On a pipe, as one line, the format scripts
// and tests read. On a terminal a person reads, as a head and a list of
// marked lines: animated, each player who responds thinks behind a spinner,
// then answers, one after the other; with the animation off, all at once.
import { Hidden } from "mystery-game-engine";

import { text } from "../view/texts.js";

/** @typedef {import("../../program/commands.js").CommandContext} CommandContext */
/** @typedef {import("../view/animation.js").RevealStep} RevealStep */
/**
 * @typedef {object} TurnReport
 * @property {string} line The whole turn on one line.
 * @property {string | null} head The first line of the list; null for none.
 * @property {string | null} [deciding] What the head says while a bot
 *   decides; null or left out for the client's own turn.
 * @property {RevealStep[]} steps Revealed one by one, under the head.
 */
/**
 * What of a turn still open is on screen already: revealed before the
 * client's prompt, so the finished turn prints only the rest.
 *
 * @typedef {object} OnScreen
 * @property {boolean} head
 * @property {number} steps
 */

/** @type {OnScreen} */
export const NOTHING_ON_SCREEN = Object.freeze({ head: false, steps: 0 });

/**
 * A blank line, then the lines: with animation, after a pause and typed
 * out, so a person can follow the turns of the bots one by one.
 *
 * @example
 * await printParagraph(["Final Answer Set: 2 7 9"], context);
 *
 * @param {string[]} lines A line may hold several, split at "\n".
 * @param {CommandContext} context
 */
export async function printParagraph(lines, { terminal, animation }) {
  terminal.print("");
  await animation.pause();
  for (const line of lines.flatMap((each) => each.split("\n"))) {
    await animation.typeLine(terminal, line);
  }
}

/**
 * A turn as a paragraph: its line, or with animation its head and its
 * revealed steps, leaving out what is on screen already.
 *
 * @example
 * await printReport(reportTurn(turn, view), context);
 *
 * @param {TurnReport} report
 * @param {CommandContext} context
 * @param {OnScreen} [onScreen]
 */
export async function printReport(
  report,
  context,
  onScreen = NOTHING_ON_SCREEN,
) {
  if (!context.animation.lists || report.steps.length === 0) {
    await printParagraph([report.line], context);
    return;
  }
  context.terminal.print("");
  await context.animation.pause();
  await printRest(report, context, onScreen);
}

/**
 * The part of a turn still open that is new since the last prompt, then a
 * blank line before the next one.
 *
 * @example
 * onScreen = await printOpenTurn(openReport(view), context, onScreen);
 *
 * @param {TurnReport} report
 * @param {CommandContext} context
 * @param {OnScreen} onScreen
 * @returns {Promise<OnScreen>} What is on screen now.
 */
export async function printOpenTurn(report, context, onScreen) {
  if (onScreen.head && onScreen.steps === report.steps.length) {
    return onScreen;
  }
  if (!onScreen.head) {
    await context.animation.pause();
  }
  await printRest(report, context, onScreen);
  context.terminal.print("");
  return { head: true, steps: report.steps.length };
}

/**
 * @param {TurnReport} report
 * @param {CommandContext} context
 * @param {OnScreen} onScreen
 */
async function printRest(report, { terminal, animation }, onScreen) {
  const { head, deciding, steps } = report;
  if (head !== null && !onScreen.head) {
    await (deciding
      ? animation.decide(terminal, deciding, head)
      : animation.typeLine(terminal, head));
    terminal.print("");
  }
  for (const step of steps.slice(onScreen.steps)) {
    await animation.reveal(terminal, step);
  }
}

/**
 * The responses to a guess, in the order they came: the client's own at
 * once, the others after thinking; an item shown is the climax.
 *
 * @example
 * guessSteps({ skippedBy: [3], shownBy: 4, shownItem: Hidden }, 2);
 * // [Player 3 skips, Player 4 shows an item]
 *
 * @param {{ skippedBy: number[], shownBy: number | null, shownItem: number | string | null }} outcome
 * @param {number} viewer The client's position.
 * @returns {RevealStep[]}
 */
export function guessSteps({ skippedBy, shownBy, shownItem }, viewer) {
  const skips = skippedBy.map((position) =>
    position === viewer
      ? { marker: "skip", text: text("play.youSkip"), thinking: null }
      : thoughtStep("skip", text("play.playerSkips", { position }), position),
  );
  if (shownBy === null) {
    const nobody = { marker: "nobody", text: text("play.nobodyShowed") };
    return [...skips, { ...nobody, thinking: null }];
  }
  return [...skips, showStep(shownBy, shownItem, viewer)];
}

/**
 * The players who skipped a guess still open, before the client responds.
 *
 * @example
 * skipSteps([2, 3]); // [Player 2 skips, Player 3 skips]
 *
 * @param {number[]} positions In the order they responded.
 * @returns {RevealStep[]}
 */
export function skipSteps(positions) {
  return positions.map((position) =>
    thoughtStep("skip", text("play.playerSkips", { position }), position),
  );
}

/**
 * @param {number} position
 * @param {number | string} item Hidden when the client may not know it.
 * @param {number} viewer
 * @returns {RevealStep}
 */
function showStep(position, item, viewer) {
  if (position === viewer) {
    const shown = text("play.youShow", { item });
    return { marker: "show", text: shown, thinking: null };
  }
  const shown =
    item === Hidden
      ? text("guessingResponse.playerShowsHidden", { position })
      : text("play.playerShows", { position, item });
  return { ...thoughtStep("show", shown, position), climax: true };
}

/**
 * @param {RevealStep["marker"]} marker
 * @param {string} line
 * @param {number} position Who thinks.
 * @returns {RevealStep}
 */
function thoughtStep(marker, line, position) {
  return { marker, text: line, thinking: text("play.thinking", { position }) };
}

/**
 * The verdict on a Final Answer, after the longest wait.
 *
 * @example
 * verdictStep(true, "Won"); // { marker: "won", text: "Won", ... }
 *
 * @param {boolean} won
 * @param {string} verdict The engine's word: an outcome or a status.
 * @returns {RevealStep}
 */
export function verdictStep(won, verdict) {
  return {
    marker: won ? "won" : "lost",
    text: verdict,
    thinking: text("play.checking"),
    climax: true,
  };
}
