// A terminal for tests: replies come from a list, printed lines are kept.
export class FakeTerminal {
  /** @type {string[]} */
  lines = [];
  /** @type {string[]} */
  prompts = [];
  /** @type {unknown[]} The timer of each ask, undefined without one. */
  timers = [];
  /** What write() wrote; a newline ends a line and moves it to lines. */
  #partial = "";
  #replies;

  /** @param {(string | symbol)[]} replies Answers to ask(), in order; then end of input. */
  constructor(replies = []) {
    this.#replies = [...replies];
  }

  /** @param {string} text */
  print(text) {
    this.lines.push(...text.split("\n"));
  }

  /** @param {string} text Typed out, without ending the line. */
  write(text) {
    const [first, ...rest] = (this.#partial + text).split("\n");
    const done = [first, ...rest].slice(0, -1);
    this.lines.push(...done);
    this.#partial = [first, ...rest].at(-1);
  }

  /**
   * @param {string} prompt
   * @param {unknown} [timer]
   * @returns {Promise<string | symbol | null>}
   */
  async ask(prompt, timer) {
    this.prompts.push(prompt);
    this.timers.push(timer);
    return this.#replies.shift() ?? null;
  }
}
