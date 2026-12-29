// A terminal that reads single keys, for menus. It echoes what it reads,
// because neither a raw terminal nor the browser's pipe does it for us.
import { createKeyQueue } from "./key-queue.ts";
import type { KeyInput } from "./key-queue.ts";
import type { Key } from "./key-reader.ts";
import type { Writable } from "node:stream";

/** The terminal to write to; a real one knows its width. */
type Output = Writable & { readonly columns?: number };

/** Null at end of input or Ctrl+C; TIME_UP when the timer ran out first. */
export type Answer = string | null | typeof TIME_UP;

export type KeyTerminal = {
  readonly print: (text: string) => void;
  readonly ask: (prompt: string, timer?: Timer) => Promise<Answer>;
  /** Writes without ending the line. */
  readonly write: (text: string) => void;
  /** Null at end of input. */
  readonly readKey: () => Promise<Key | null>;
  /** Replaces the screen drawn by the last render. */
  readonly render: (lines: readonly string[]) => void;
  /** Gives the keyboard back to the shell. */
  readonly close: () => void;
};

/** A countdown drawn before the prompt while asking. */
export type Timer = {
  /** In seconds, on the clock of `now`. */
  readonly endsAt: number;
  readonly now: () => number;
  readonly label: (seconds: number) => string;
};

type Ticking = {
  /** How often a countdown is redrawn. */
  readonly tickMs: number;
};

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
 */
export function createKeyTerminal(
  input: KeyInput,
  output: Output,
  { tickMs = TICK_MS }: Partial<Ticking> = {},
): KeyTerminal {
  const keys = createKeyQueue(input);
  const screen = createScreen(output);
  const readKey = untilInterrupted(keepPending(keys.next));
  return {
    print: screen.print,
    write: screen.write,
    ...whileRunning(screen, output, { ...readKey, tickMs }),
    readKey: readKey.next,
    close: keys.close,
  };
}

/**
 * A key asked for while a countdown ticks may come after the ask is over:
 * it is kept for whoever reads next, so no key is lost.
 *
 * @returns peek gives the next key without taking it.
 */
function keepPending(nextKey: () => Promise<Key | null>): {
  readonly next: () => Promise<Key | null>;
  readonly peek: () => Promise<Key | null>;
} {
  let pending: Promise<Key | null> | null = null;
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

/** What asks and draws: after Ctrl+C nothing more is asked or drawn. */
function whileRunning(
  screen: DrawnScreen,
  output: Output,
  readKey: KeyReading,
): Pick<KeyTerminal, "ask" | "render"> {
  return {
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
 */
function untilInterrupted(keys: ReturnType<typeof keepPending>): {
  readonly next: () => Promise<Key | null>;
  readonly peek: () => Promise<Key | null>;
  readonly interrupted: () => boolean;
} {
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

type DrawnScreen = Pick<KeyTerminal, "print" | "write" | "render"> & {
  /** The next render starts below, and replaces nothing. */
  readonly leave: () => void;
};

/** Remembers how tall the last render was, so the next one can replace it. */
function createScreen(output: Output): DrawnScreen {
  let height = 0;
  const write = (text: string) => {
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
 * @returns The rows the lines take on screen.
 */
function countRows(lines: readonly string[], columns: number): number {
  return lines.reduce(
    (rows, line) => rows + Math.max(1, Math.ceil(line.length / columns)),
    0,
  );
}

async function readLine(
  nextKey: () => Promise<Key | null>,
  output: Output,
): Promise<string | null> {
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

/** @returns The line after the key. */
function editLine(line: string, key: Key, output: Output): string {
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

function askLine(asking: Asking): Promise<Answer> {
  const { timer } = asking;
  if (timer === undefined) {
    asking.output.write(asking.prompt);
    return readLine(asking.readKey.next, asking.output);
  }
  return readTimedLine({ ...asking, timer });
}

type KeyReading = ReturnType<typeof untilInterrupted> & Ticking;

type TimedAsking = Asking & { readonly timer: Timer };

type Asking = {
  readonly prompt: string;
  readonly timer: Timer | undefined;
  readonly readKey: KeyReading;
  readonly output: Output;
};

/**
 * Reads a line while the timer's seconds are drawn before the prompt. The
 * line is redrawn on every tick, with what was typed so far.
 */
async function readTimedLine(asking: TimedAsking): Promise<Answer> {
  const { timer, readKey, output } = asking;
  let line = "";
  drawTimedLine(asking, line);
  for (;;) {
    const key = await keyOrTick(readKey, timer);
    if (key === TICK) {
      drawTimedLine(asking, line);
      continue;
    }
    const step = readTimedKey(key, line, output);
    if ("end" in step) {
      return step.end;
    }
    line = step.line;
  }
}

function drawTimedLine(
  { prompt, timer, output }: TimedAsking,
  line: string,
): void {
  const seconds = Math.max(0, Math.ceil(timer.endsAt - timer.now()));
  output.write(`${REDRAW_LINE}${timer.label(seconds)}${prompt}${line}`);
}

/** @returns The line after this key, or how the ask ends. */
function readTimedKey(
  key: Key | null | typeof TIME_UP,
  line: string,
  output: Output,
): { readonly line: string } | { readonly end: Answer } {
  if (key === "enter" || key === TIME_UP) {
    output.write("\n");
    return { end: key === TIME_UP ? TIME_UP : line };
  }
  if (key === null || key === "interrupt") {
    return { end: null };
  }
  return { line: editLine(line, key, output) };
}

/**
 * The next key, a tick to redraw, or TIME_UP. A key that has not come yet
 * stays pending for the next read.
 */
async function keyOrTick(
  readKey: KeyReading,
  { endsAt, now }: Timer,
): Promise<Key | null | typeof TICK | typeof TIME_UP> {
  const left = endsAt - now();
  if (left <= 0) {
    return TIME_UP;
  }
  let timeout: NodeJS.Timeout | undefined;
  const tick = new Promise<typeof TICK>((resolve) => {
    timeout = setTimeout(resolve, Math.min(readKey.tickMs, left * 1000), TICK);
  });
  const first = await Promise.race([readKey.peek(), tick]);
  clearTimeout(timeout);
  return first === TICK ? TICK : readKey.next();
}
