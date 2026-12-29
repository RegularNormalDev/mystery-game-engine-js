// A terminal on Node streams. Lines are read in order from one iterator, so
// answers piped in by tests or the browser terminal are never lost.
import { createInterface } from "node:readline";
import type { Terminal } from "../../program/commands.ts";
import type { Readable, Writable } from "node:stream";

/**
 * @example
 * const terminal = createLineTerminal(process.stdin, process.stdout);
 * const name = await terminal.ask("Name: ");
 */
export function createLineTerminal(
  input: Readable,
  output: Writable,
): Terminal & { readonly close: () => void } {
  const reader = createInterface({ input, crlfDelay: Infinity });
  const lines = reader[Symbol.asyncIterator]();
  return {
    print: (text) => output.write(`${text}\n`),
    write: (text) => output.write(text),
    ask: async (prompt) => {
      output.write(prompt);
      const next = await lines.next();
      return next.done ? null : next.value;
    },
    close: () => reader.close(),
  };
}
