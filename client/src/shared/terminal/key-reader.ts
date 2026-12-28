// Turns the bytes of a keyboard into key names. The same parser serves a real
// terminal in raw mode and a pipe, where the browser terminal sends raw keys.

/** A key is one of these names, or the single printable character itself. */
export type Key =
  | "up"
  | "down"
  | "left"
  | "right"
  | "enter"
  | "backspace"
  | "escape"
  | "interrupt"
  | string;

const ESCAPE = "\u001b";
const SEQUENCES: readonly (readonly [sequence: string, key: Key])[] =
  Object.entries({
    "\u001b[A": "up",
    "\u001b[B": "down",
    "\u001b[C": "right",
    "\u001b[D": "left",
    "\u001bOA": "up",
    "\u001bOB": "down",
    "\u001bOC": "right",
    "\u001bOD": "left",
    "\r": "enter",
    "\n": "enter",
    "\u007f": "backspace",
    "\b": "backspace",
    "\u0003": "interrupt",
  });
// Other escape sequences (Delete, Home, Ctrl+arrows, ...) are read and ignored.
// The Escape byte is spliced in, so the patterns hold no control character.
const OTHER_SEQUENCE = new RegExp(`^${ESCAPE}(\\[[0-9;?]*[A-Za-z~]|O[A-Za-z])`);
const UNFINISHED_SEQUENCE = new RegExp(`^${ESCAPE}(\\[[0-9;?]*|O)?$`);

export type KeyParser = {
  /** Keys completed by this text. */
  readonly feed: (text: string) => readonly Key[];
  /** Gives up on a waiting sequence: a lone Escape is the escape key. */
  readonly flush: () => readonly Key[];
  /** True while a sequence may still continue. */
  readonly isWaiting: () => boolean;
};

/**
 * @example
 * const parser = createKeyParser();
 * parser.feed("\u001b[B7"); // ["down", "7"]
 */
export function createKeyParser(): KeyParser {
  let pending = "";
  return {
    feed(text) {
      const { keys, rest } = readKeys(pending + text);
      pending = rest;
      return keys;
    },
    flush() {
      const keys = pending === ESCAPE ? ["escape"] : [];
      pending = "";
      return keys;
    },
    isWaiting: () => pending !== "",
  };
}

/** @returns What is left is an unfinished sequence. */
function readKeys(text: string): {
  readonly keys: readonly Key[];
  readonly rest: string;
} {
  const keys: Key[] = [];
  let rest = text;
  while (rest !== "") {
    const step = readOne(rest);
    if (step === null) {
      break;
    }
    if (step.key !== null) {
      keys.push(step.key);
    }
    rest = rest.slice(step.length);
  }
  return { keys, rest };
}

/**
 * @param text Not empty.
 * @returns Null when more bytes are needed.
 */
function readOne(
  text: string,
): { readonly key: Key | null; readonly length: number } | null {
  const known = SEQUENCES.find(([sequence]) => text.startsWith(sequence));
  if (known !== undefined) {
    const [sequence, key] = known;
    return { key, length: sequence.length };
  }
  if (text.startsWith(ESCAPE)) {
    return readUnknownEscape(text);
  }
  // The whole character: some take two places in a string.
  const [character = ""] = text;
  return {
    key: isPrintable(character) ? character : null,
    length: character.length,
  };
}

/**
 * @param text Starts with Escape and is no known key.
 * @returns Null when more bytes are needed.
 */
function readUnknownEscape(
  text: string,
): { readonly key: Key | null; readonly length: number } | null {
  const other = OTHER_SEQUENCE.exec(text);
  if (other) {
    return { key: null, length: other[0].length };
  }
  return UNFINISHED_SEQUENCE.test(text)
    ? null
    : { key: "escape", length: ESCAPE.length };
}

function isPrintable(character: string): boolean {
  return character >= " " && character !== "\u007f";
}
