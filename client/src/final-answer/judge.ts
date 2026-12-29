// Judges one final answer with the engine's final-answer rules, so the most
// important module can be checked by hand and from Playwright.
import {
  InvalidFinalAnswer,
  SubsetKind,
  buildGlobalItemSet,
  createSubset,
  evaluateFinalAnswer,
  isInvalid,
  outcomeOfFinalAnswer,
  partitionItemSet,
} from "mystery-game-engine";

import type { Invalid, Partition } from "mystery-game-engine";
import { formatItems } from "../shared/view/formatting.ts";
import { reportPrecondition } from "../shared/game/report-precondition.ts";
import { text } from "../shared/view/texts.ts";
import type { CommandContext, Terminal } from "../program/commands.ts";
import type { CommandOptions } from "../shared/command-line/arguments.ts";

const REJECTED_CODE = 1;

/**
 * Builds the partition from the Global Item Set and the items of the Final
 * Answer Set, then asks the engine for the verdict and the outcome.
 *
 * @example
 * judgeFinalAnswer({ global: 9, correct: [1, 3, 9], finalAnswer: [9, 1, 3] }, context);
 * // prints "Verdict: Correct" and "Outcome: Won"
 *
 * @param options Needs global, correct and finalAnswer.
 * @returns 1 when the engine rejects the Final Answer Set or
 *   breaks a precondition.
 * @throws {Error} When a list is missing.
 */
export function judgeFinalAnswer(
  options: CommandOptions,
  context: CommandContext,
): number | undefined {
  const { global, correct, finalAnswer } = options;
  const { terminal } = context;
  if (correct === undefined || finalAnswer === undefined) {
    throw new Error(text("errors.judgeNeedsLists"));
  }
  terminal.print(text("judge.finalAnswerSet", { items: formatItems(correct) }));
  terminal.print(
    text("judge.finalAnswer", { items: formatItems(finalAnswer) }),
  );
  try {
    return judgeInPartition(global, correct, finalAnswer, context);
  } catch (error) {
    return reportRejection(error, terminal);
  }
}

function judgeInPartition(
  global: number,
  correct: readonly number[],
  finalAnswer: readonly number[],
  context: CommandContext,
): number | undefined {
  const { terminal, debugLog } = context;
  const partition = partitionWithFinalAnswerSet(global, correct);
  if (isInvalid(partition)) {
    terminal.print(text("judge.cannotJudge", { reason: partition.reason }));
    return REJECTED_CODE;
  }
  const verdict = evaluateFinalAnswer(partition, finalAnswer);
  const outcome = outcomeOfFinalAnswer(partition, finalAnswer);
  debugLog("judge.result", { verdict, outcome });
  terminal.print(text("judge.result", { verdict, outcome }));
  return undefined;
}

/**
 * @returns The partition, or what the engine says is invalid.
 * @throws {Error} When the Global Item Set breaks its precondition.
 */
function partitionWithFinalAnswerSet(
  global: number,
  correct: readonly number[],
): Partition | Invalid {
  const globalItemSet = buildGlobalItemSet(global);
  const subset = createSubset(
    globalItemSet,
    SubsetKind.FinalAnswerSet,
    correct,
  );
  return isInvalid(subset) ? subset : partitionItemSet(globalItemSet, [subset]);
}

/** @returns The exit code, undefined when only the answer is refused. */
function reportRejection(
  error: unknown,
  terminal: Terminal,
): number | undefined {
  if (error instanceof InvalidFinalAnswer) {
    terminal.print(text("judge.invalid", { reason: error.reason }));
    return undefined;
  }
  return reportPrecondition(error, terminal);
}
