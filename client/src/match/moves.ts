// Reads the moves a user types in a match.
import { FinalAnswerAction, GuessAction } from "mystery-game-engine";

import type {
  ChosenAction,
  MainActionKind,
  Response,
} from "mystery-game-engine";
import { ownValue } from "../shared/command-line/own-value.ts";
import { splitLine } from "../shared/command-line/arguments.ts";
import { mainMoveReader, readResponse } from "../shared/game/read-items.ts";

/** How to ask for one move. */
type MoveInput = {
  /** The keys of the texts. */
  readonly prompt: string;
  readonly hint: string;
  readonly read: (line: string) => ChosenAction | Response | null;
};

const KIND_BY_WORD: Readonly<Record<string, MainActionKind>> = {
  guess: GuessAction,
  answer: FinalAnswerAction,
};

/**
 * @example
 * readAction("guess 1 2 3"); // { kind: GuessAction, move: [1, 2, 3] }
 *
 * @returns Null when it is neither a guess nor an answer with whole numbers.
 */
function readAction(line: string): ChosenAction | null {
  const [word = "", ...rest] = splitLine(line);
  const kind = ownValue(KIND_BY_WORD, word.toLowerCase());
  return kind === undefined ? null : mainMoveReader(kind)(rest.join(" "));
}

/**
 * How to ask for each of the two moves of a match.
 *
 * @example
 * MOVE_INPUTS.response.read("skip"); // { type: "Skip" }
 */
export const MOVE_INPUTS: Readonly<Record<"action" | "response", MoveInput>> =
  Object.freeze({
    action: {
      prompt: "match.actionPrompt",
      hint: "match.notAnAction",
      read: readAction,
    },
    response: {
      prompt: "guessingResponse.prompt",
      hint: "guessingResponse.notAnItem",
      read: readResponse,
    },
  });
