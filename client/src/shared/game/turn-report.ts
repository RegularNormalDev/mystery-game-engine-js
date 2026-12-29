// How a finished turn is printed. On a pipe, as one line, the format scripts
// and tests read. On a terminal a user reads, as a head and a list of
// marked lines: animated, each player who responds thinks behind a spinner,
// then answers, one after the other; with the animation off, all at once.
import { Hidden } from "mystery-game-engine";

import type { GuessOutcome } from "mystery-game-engine";
import { text } from "../view/texts.ts";
import type { CommandContext } from "../../program/commands.ts";
import type { RevealStep } from "../view/animation.ts";

/** What printing a turn needs of the context of a command. */
export type Printing = Pick<CommandContext, "terminal" | "animation">;

export type TurnReport = {
  /** The whole turn on one line. */
  readonly line: string;
  /** The first line of the list; null for none. */
  readonly head: string | null;
  /**
   * What the head says while a bot decides; null or left out for the client's
   * own turn.
   */
  readonly deciding?: string | null;
  /** Revealed one by one, under the head. */
  readonly steps: readonly RevealStep[];
};

/**
 * What of a turn still open is on screen already: revealed before the
 * client's prompt, so the finished turn prints only the rest.
 */
export type OnScreen = {
  readonly head: boolean;
  readonly steps: number;
};

export const NOTHING_ON_SCREEN: OnScreen = Object.freeze({
  head: false,
  steps: 0,
});

/**
 * A blank line, then the lines: with animation, after a pause and typed
 * out, so a user can follow the turns of the bots one by one.
 *
 * @example
 * await printParagraph(["Final Answer Set: 2 7 9"], context);
 *
 * @param lines A line may hold several, split at "\n".
 */
export async function printParagraph(
  lines: readonly string[],
  { terminal, animation }: Printing,
): Promise<void> {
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
 */
export async function printReport(
  report: TurnReport,
  context: Printing,
  onScreen: OnScreen = NOTHING_ON_SCREEN,
): Promise<void> {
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
 * @returns What is on screen now.
 */
export async function printOpenTurn(
  report: TurnReport,
  context: Printing,
  onScreen: OnScreen,
): Promise<OnScreen> {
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

async function printRest(
  report: TurnReport,
  { terminal, animation }: Printing,
  onScreen: OnScreen,
): Promise<void> {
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
 * @param viewer The client's position.
 */
export function guessSteps(
  {
    skippedBy,
    shownBy,
    shownItem,
  }: Pick<GuessOutcome, "skippedBy" | "shownBy" | "shownItem">,
  viewer: number,
): readonly RevealStep[] {
  const skips = skippedBy.map((position): RevealStep =>
    position === viewer
      ? { marker: "skip", text: text("play.youSkip"), thinking: null }
      : thoughtStep("skip", text("play.playerSkips", { position }), position),
  );
  if (shownBy === null) {
    const nobody = text("play.nobodyShowed");
    return [...skips, { marker: "nobody", text: nobody, thinking: null }];
  }
  return [...skips, showStep(shownBy, shownItem, viewer)];
}

/**
 * The players who skipped a guess still open, before the client responds.
 *
 * @example
 * skipSteps([2, 3]); // [Player 2 skips, Player 3 skips]
 *
 * @param positions In the order they responded.
 */
export function skipSteps(positions: readonly number[]): readonly RevealStep[] {
  return positions.map((position) =>
    thoughtStep("skip", text("play.playerSkips", { position }), position),
  );
}

/** @param item Hidden when the client may not know it. */
function showStep(
  position: number,
  item: GuessOutcome["shownItem"],
  viewer: number,
): RevealStep {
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

/** @param position Who thinks. */
function thoughtStep(
  marker: RevealStep["marker"],
  line: string,
  position: number,
): RevealStep {
  return { marker, text: line, thinking: text("play.thinking", { position }) };
}

/**
 * The verdict on a Final Answer, after the longest wait.
 *
 * @example
 * verdictStep(true, "Won"); // { marker: "won", text: "Won", ... }
 *
 * @param verdict The engine's word: an outcome or a status.
 */
export function verdictStep(won: boolean, verdict: string): RevealStep {
  return {
    marker: won ? "won" : "lost",
    text: verdict,
    thinking: text("play.checking"),
    climax: true,
  };
}
