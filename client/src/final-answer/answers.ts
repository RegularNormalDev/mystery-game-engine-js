// Ready-made client answers for scenarios. They build test inputs only: whether
// an answer is correct, incorrect or invalid is decided by the engine.
import { ownValue } from "../shared/command-line/own-value.ts";
import { text } from "../shared/view/texts.ts";
import type { Item } from "mystery-game-engine";

type ClientAnswer = (finalAnswerSet: readonly Item[]) => readonly Item[];

const answerBuilders: Readonly<Record<string, ClientAnswer>> = {
  correct: (finalAnswerSet) => [...finalAnswerSet],
  incorrect: (finalAnswerSet) => [
    smallestMissingItem(finalAnswerSet),
    ...finalAnswerSet.slice(1),
  ],
  short: (finalAnswerSet) => finalAnswerSet.slice(1),
  empty: () => [],
  duplicate: (finalAnswerSet) => {
    const first = finalAnswerSet.slice(0, 1);
    return [...first, ...first, ...finalAnswerSet.slice(2)];
  },
};

/** The answer names a user can pass with --answer. */
export const ANSWER_NAMES = Object.keys(answerBuilders);

/**
 * The client's answer for a scenario, by name.
 *
 * @example
 * clientAnswerFor("short")([4, 1, 7]); // [1, 7]
 *
 * @param answerName One of ANSWER_NAMES.
 * @throws {Error} For an unknown name.
 */
export function clientAnswerFor(answerName: string): ClientAnswer {
  const builder = ownValue(answerBuilders, answerName);
  if (!builder) {
    throw new Error(
      text("errors.unknownAnswer", {
        name: answerName,
        names: ANSWER_NAMES.join(", "),
      }),
    );
  }
  return builder;
}

/**
 * The Global Item Set is 1 to N and the Final Answer Set is smaller than it, so the
 * smallest whole number missing from the Final Answer Set is in the Global Item Set.
 */
function smallestMissingItem(finalAnswerSet: readonly Item[]): Item {
  let candidate = 1;
  while (finalAnswerSet.includes(candidate)) {
    candidate += 1;
  }
  return candidate;
}
