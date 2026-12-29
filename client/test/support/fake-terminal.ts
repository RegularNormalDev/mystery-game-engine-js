// A terminal for tests: replies come from a list, printed lines are kept.
import type { Terminal } from "../../src/program/commands.ts";
import type { Answer, Timer } from "../../src/shared/terminal/key-terminal.ts";

export class FakeTerminal implements Terminal {
  lines: string[] = [];
  prompts: string[] = [];
  /** The timer of each ask, undefined without one. */
  timers: (Timer | undefined)[] = [];
  /** What write() wrote; a newline ends a line and moves it to lines. */
  #partial = "";
  #replies: Answer[];

  /** @param replies Answers to ask(), in order; then end of input. */
  constructor(replies: readonly Answer[] = []) {
    this.#replies = [...replies];
  }

  print(text: string): void {
    this.lines.push(...text.split("\n"));
  }

  /** @param text Typed out, without ending the line. */
  write(text: string): void {
    const parts = (this.#partial + text).split("\n");
    this.#partial = parts.pop() ?? "";
    this.lines.push(...parts);
  }

  async ask(prompt: string, timer?: Timer): Promise<Answer> {
    this.prompts.push(prompt);
    this.timers.push(timer);
    return this.#replies.shift() ?? null;
  }
}
