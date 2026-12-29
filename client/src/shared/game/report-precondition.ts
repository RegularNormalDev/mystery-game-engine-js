// What a command prints when the engine says its input breaks a precondition.
import { text } from "../view/texts.ts";
import type { Terminal } from "../../program/commands.ts";

const PRECONDITION_FAILED_CODE = 1;

/**
 * The engine's preconditions throw a plain Error; other error types are bugs
 * and must not be shown as a game result.
 *
 * @example
 * reportPrecondition(new Error("empty set"), terminal); // 1
 *
 * @returns The exit code.
 * @throws {unknown} Anything that is not a plain Error.
 */
export function reportPrecondition(error: unknown, terminal: Terminal): number {
  if (!(error instanceof Error) || error.constructor !== Error) {
    throw error;
  }
  terminal.print(text("result.precondition", { message: error.message }));
  return PRECONDITION_FAILED_CODE;
}
