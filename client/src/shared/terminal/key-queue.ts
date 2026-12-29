// Reads a stream of keyboard bytes into a queue of keys that menus take one at
// a time. On a real terminal it switches on raw mode; a pipe needs nothing.
import { createKeyParser } from "./key-reader.ts";
import type { Key, KeyParser } from "./key-reader.ts";
import type { Readable } from "node:stream";

export type KeyInput = Readable & {
  readonly isTTY?: boolean;
  readonly setRawMode?: (raw: boolean) => void;
};

export type KeyQueue = {
  /** Null at end of input. */
  readonly next: () => Promise<Key | null>;
  /** Stops reading and leaves raw mode. */
  readonly close: () => void;
};

/** Who waits for the next key. */
type KeyReader = (key: Key | null) => void;

const LONE_ESCAPE_WAIT_MS = 30;

/**
 * @example
 * const keys = createKeyQueue(process.stdin);
 * const key = await keys.next(); // "up", "enter", "7", ...
 * keys.close();
 */
export function createKeyQueue(input: KeyInput): KeyQueue {
  const queue = createQueue();
  const feeder = createFeeder(createKeyParser(), queue);
  input.setEncoding?.("utf8");
  input.on("data", feeder.data);
  input.on("end", feeder.end);
  if (input.isTTY) {
    input.setRawMode?.(true);
  }
  return {
    next: queue.next,
    close: () => stopReading(input, feeder),
  };
}

function stopReading(input: KeyInput, feeder: Feeder): void {
  feeder.stop();
  input.off("data", feeder.data);
  input.off("end", feeder.end);
  if (input.isTTY) {
    input.setRawMode?.(false);
  }
  input.pause();
}

type Queue = {
  readonly push: (key: Key) => void;
  readonly next: () => Promise<Key | null>;
  readonly end: () => void;
};

/** Keys wait here until a reader asks; a reader waits here until a key comes. */
function createQueue(): Queue {
  const keys: Key[] = [];
  const readers: KeyReader[] = [];
  let ended = false;
  return {
    push: (key) => {
      const reader = readers.shift();
      if (reader === undefined) {
        keys.push(key);
      } else {
        reader(key);
      }
    },
    next: () => takeKey(keys, readers, () => ended),
    end: () => {
      ended = true;
      readers.splice(0).forEach((resolve) => resolve(null));
    },
  };
}

function takeKey(
  keys: Key[],
  readers: KeyReader[],
  isEnded: () => boolean,
): Promise<Key | null> {
  const key = keys.shift();
  if (key !== undefined) {
    return Promise.resolve(key);
  }
  if (isEnded()) {
    return Promise.resolve(null);
  }
  return new Promise((resolve) => readers.push(resolve));
}

type Feeder = {
  readonly data: (chunk: unknown) => void;
  readonly end: () => void;
  readonly stop: () => void;
};

/**
 * Feeds input chunks to the parser. A lone Escape is only an Escape when
 * nothing follows it, so the feeder waits a moment before flushing it.
 */
function createFeeder(parser: KeyParser, queue: Queue): Feeder {
  let timer: NodeJS.Timeout | undefined;
  const flush = () => parser.flush().forEach(queue.push);
  return {
    data: (chunk) => {
      clearTimeout(timer);
      parser.feed(String(chunk)).forEach(queue.push);
      if (parser.isWaiting()) {
        timer = setTimeout(flush, LONE_ESCAPE_WAIT_MS);
      }
    },
    end: () => {
      clearTimeout(timer);
      flush();
      queue.end();
    },
    stop: () => clearTimeout(timer),
  };
}
