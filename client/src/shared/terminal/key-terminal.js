// A terminal that reads single keys, for menus. It echoes what it reads,
// because neither a raw terminal nor the browser's pipe does it for us.
import { createKeyQueue } from "./key-queue.js";

/** @typedef {import("./key-reader.js").Key} Key */
/** @typedef {import("./key-queue.js").KeyInput} KeyInput */
/**
 * @typedef {object} KeyTerminal
 * @property {(text: string) => void} print
 * @property {(prompt: string, timer?: Timer) => Promise<string | null | typeof TIME_UP>} ask
 *   Null at end of input or Ctrl+C; TIME_UP when the timer ran out first.
 * @property {(text: string) => void} write Writes without ending the line.
 * @property {() => Promise<Key | null>} readKey Null at end of input.
 * @property {(lines: string[]) => void} render Replaces the screen drawn by the last render.
 * @property {() => void} close Gives the keyboard back to the shell.
 */

/**
 * @typedef {object} Timer A countdown drawn before the prompt while asking.
 * @property {number} endsAt In seconds, on the clock of `now`.
 * @property {() => number} now
 * @property {(seconds: number) => string} label
 */

/** What ask gives when the timer runs out before Enter. */
export const TIME_UP = Symbol("time up");

const ERASE_LAST_CHARACTER = "\b \b";
const REDRAW_LINE = "\r\u001b[K";
const DEFAULT_COLUMNS = 80;
const TICK_MS = 1000;
const TICK = Symbol("tick");

/**
 * @example
 * const terminal = createKeyTerminal(process.stdin, process.stdout);
 * terminal.render(["> Play", "  Exit"]);
 * const key = await terminal.readKey(); // "down"
 *
 * @param {KeyInput} input
 * @param {import("node:stream").Writable} output
 * @param {{ tickMs?: number }} [options] tickMs: how often a countdown is redrawn.
 * @returns {KeyTerminal}
 */
export function createKeyTerminal(input, output, { tickMs = TICK_MS } = {}) {
  const keys = createKeyQueue(input);
  const screen = createScreen(output);
  const readKey = untilInterrupted(keepPending(keys.next));
  return {
    ...whileRunning(screen, output, { ...readKey, tickMs }),
    readKey: readKey.next,
    close: keys.close,
  };
}

/**
 * A key asked for while a countdown ticks may come after the ask is over:
 * it is kept for whoever reads next, so no key is lost.
 *
 * @param {() => Promise<Key | null>} nextKey
 * @returns {{ next: () => Promise<Key | null>, peek: () => Promise<Key | null> }}
 *   peek gives the next key without taking it.
 */
function keepPending(nextKey) {
  let pending = null;
  const peek = () => {
    pending ??= nextKey();
    return pending;
  };
  return {
    peek,
    next: () => {
      const key = peek();
      pending = null;
      return key;
    },
  };
}

/**
 * What writes to the screen: after Ctrl+C nothing more is asked or drawn.
 *
 * @param {ReturnType<typeof createScreen>} screen
 * @param {import("node:stream").Writable} output
 * @param {ReturnType<typeof untilInterrupted> & { tickMs: number }} readKey
 * @returns {Pick<KeyTerminal, "print" | "write" | "ask" | "render">}
 */
function whileRunning(screen, output, readKey) {
  return {
    print: screen.print,
    write: screen.write,
    ask: (prompt, timer) => {
      if (readKey.interrupted()) {
        return Promise.resolve(null);
      }
      screen.leave();
      return askLine({ prompt, timer, readKey, output });
    },
    render: (lines) => {
      if (!readKey.interrupted()) {
        screen.render(lines);
      }
    },
  };
}

/**
 * Ctrl+C leaves the program, so once read it is the only key from then on:
 * whatever asked at that moment, every menu and shell above it ends too.
 *
 * @param {ReturnType<typeof keepPending>} keys
 * @returns {{ next: () => Promise<Key | null>, peek: () => Promise<Key | null>, interrupted: () => boolean }}
 */
function untilInterrupted(keys) {
  let interrupted = false;
  return {
    next: async () => {
      if (interrupted) {
        return "interrupt";
      }
      const key = await keys.next();
      interrupted = key === "interrupt";
      return key;
    },
    peek: keys.peek,
    interrupted: () => interrupted,
  };
}

/**
 * Remembers how tall the last render was, so the next one can replace it.
 *
 * @param {import("node:stream").Writable} output
 * @returns {{ print: (text: string) => void, write: (text: string) => void, render: (lines: string[]) => void, leave: () => void }}
 */
function createScreen(output) {
  let height = 0;
  const write = (text) => {
    height = 0;
    output.write(text);
  };
  return {
    print: (text) => write(`${text}\n`),
    write,
    render: (lines) => {
      const erase = height === 0 ? "" : `\u001b[${height}A\r\u001b[J`;
      output.write(`${erase}${lines.join("\n")}\n`);
      height = countRows(lines, output.columns ?? DEFAULT_COLUMNS);
    },
    leave: () => {
      height = 0;
    },
  };
}

/**
 * A line longer than the terminal is wrapped onto more rows.
 *
 * @param {string[]} lines
 * @param {number} columns
 * @returns {number} The rows the lines take on screen.
 */
function countRows(lines, columns) {
  return lines.reduce(
    (rows, line) => rows + Math.max(1, Math.ceil(line.length / columns)),
    0,
  );
}

/**
 * @param {() => Promise<Key | null>} nextKey
 * @param {import("node:stream").Writable} output
 * @returns {Promise<string | null>}
 */
async function readLine(nextKey, output) {
  let line = "";
  for (;;) {
    const key = await nextKey();
    if (key === null || key === "interrupt") {
      return null;
    }
    if (key === "enter") {
      output.write("\n");
      return line;
    }
    line = editLine(line, key, output);
  }
}

/**
 * @param {string} line
 * @param {Key} key
 * @param {import("node:stream").Writable} output
 * @returns {string} The line after the key.
 */
function editLine(line, key, output) {
  if (key === "backspace" && line !== "") {
    output.write(ERASE_LAST_CHARACTER);
    return line.slice(0, -1);
  }
  if (key.length === 1) {
    output.write(key);
    return line + key;
  }
  return line;
}

/**
 * @param {Asking} asking
 * @returns {Promise<string | null | typeof TIME_UP>}
 */
function askLine(asking) {
  if (asking.timer === undefined) {
    asking.output.write(asking.prompt);
    return readLine(asking.readKey.next, asking.output);
  }
  return readTimedLine(asking);
}

/**
 * @typedef {object} Asking
 * @property {string} prompt
 * @property {Timer | undefined} timer
 * @property {ReturnType<typeof untilInterrupted> & { tickMs: number }} readKey
 * @property {import("node:stream").Writable} output
 */

/**
 * Reads a line while the timer's seconds are drawn before the prompt. The
 * line is redrawn on every tick, with what was typed so far.
 *
 * @param {Asking} asking
 * @returns {Promise<string | null | typeof TIME_UP>}
 */
async function readTimedLine({ prompt, timer, readKey, output }) {
  const draw = (line) => {
    const seconds = Math.max(0, Math.ceil(timer.endsAt - timer.now()));
    output.write(`${REDRAW_LINE}${timer.label(seconds)}${prompt}${line}`);
  };
  let line = "";
  draw(line);
  for (;;) {
    const key = await keyOrTick(readKey, timer);
    const end = endOfTimedLine(key, line, output);
    if (end !== null) {
      return end.value;
    }
    if (key === TICK) {
      draw(line);
    } else {
      line = editLine(line, key, output);
    }
  }
}

/**
 * @param {Key | null | typeof TICK | typeof TIME_UP} key
 * @param {string} line
 * @param {import("node:stream").Writable} output
 * @returns {{ value: string | null | typeof TIME_UP } | null} Null while
 *   the line goes on.
 */
function endOfTimedLine(key, line, output) {
  if (key === "enter" || key === TIME_UP) {
    output.write("\n");
    return { value: key === TIME_UP ? TIME_UP : line };
  }
  return key === null || key === "interrupt" ? { value: null } : null;
}

/**
 * The next key, a tick to redraw, or TIME_UP. A key that has not come yet
 * stays pending for the next read.
 *
 * @param {ReturnType<typeof untilInterrupted> & { tickMs: number }} readKey
 * @param {Timer} timer
 * @returns {Promise<Key | null | typeof TICK | typeof TIME_UP>}
 */
async function keyOrTick(readKey, { endsAt, now }) {
  const left = endsAt - now();
  if (left <= 0) {
    return TIME_UP;
  }
  let timeout;
  const tick = new Promise((resolve) => {
    timeout = setTimeout(resolve, Math.min(readKey.tickMs, left * 1000), TICK);
  });
  const first = await Promise.race([readKey.peek(), tick]);
  clearTimeout(timeout);
  return first === TICK ? TICK : readKey.next();
}
