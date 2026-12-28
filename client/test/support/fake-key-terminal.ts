// A key terminal for tests: keys and typed lines come from lists, and every
// rendered screen is kept so tests can read what the user would see.
import { FakeTerminal } from "./fake-terminal.ts";
import type { Key } from "../../src/shared/terminal/key-reader.ts";
import type {
  Answer,
  KeyTerminal,
} from "../../src/shared/terminal/key-terminal.ts";

export class FakeKeyTerminal extends FakeTerminal implements KeyTerminal {
  frames: (readonly string[])[] = [];
  #keys: Key[];

  /**
   * @param keys Keys for readKey(), in order; then end of input.
   * @param replies Answers to ask(), in order.
   */
  constructor(keys: readonly Key[] = [], replies: readonly Answer[] = []) {
    super(replies);
    this.#keys = [...keys];
  }

  async readKey(): Promise<Key | null> {
    return this.#keys.shift() ?? null;
  }

  render(lines: readonly string[]): void {
    this.frames.push(lines);
  }

  /** @returns The screen the user sees now. */
  lastFrame(): readonly string[] {
    return this.frames.at(-1) ?? [];
  }

  close(): void {}
}
