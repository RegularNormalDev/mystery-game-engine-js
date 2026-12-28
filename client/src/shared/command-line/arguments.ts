// Turns command line words into a command and its options. Only the input
// format is checked here; sizes are checked by the engine.
import { ownValue } from "./own-value.ts";
import { readTime } from "./time-presets.ts";
import { text } from "../view/texts.ts";

/** The sizes of the sets: a number for one game, a list for a scale run. */
export type SizeOptions<Size> = {
  /** Size of the Global Item Set. */
  readonly global: Size;
  /** Size of the Final Answer Set. */
  readonly "final-answer-set": Size;
  /** Number of players. */
  readonly players: Size;
  /** Size of each Player Set. */
  readonly "player-set": Size;
};

/** The options that are not sizes. */
export type OtherOptions = {
  /** Client answer name, for scenario and scale. */
  readonly answer: string;
  /** Which flow to run. */
  readonly flow: string;
  /** Client response name, for the guessing flow. */
  readonly response: string;
  /** Makes the run repeatable. */
  readonly seed: number | undefined;
  /** Writes JSON debug lines to stderr. */
  readonly debug: boolean;
  /** Reads raw keys from stdin, as the browser terminal sends them. */
  readonly keys: boolean;
  /** For partition: hand the subsets to the engine without createSubset. */
  readonly raw: boolean;
  /** For partition: subsets written kind[@owner]:items and joined by "/", or none. */
  readonly subsets: string;
  /** For partition: kind[@owner] of the subset to look up. */
  readonly find: string;
  /** The Final Answer Set, for judge. */
  readonly correct: readonly number[] | undefined;
  /** Final answer, for judge. */
  readonly finalAnswer: readonly number[] | undefined;
  /** Player Set of player 1, used by respond. */
  readonly held: readonly number[] | undefined;
  /** Player Set of player 2, used by respond. */
  readonly others: readonly number[] | undefined;
  /** Guess to respond to, used by respond. */
  readonly guessed: readonly number[] | undefined;
  /** For partition: the Global Item Set as written, instead of one built from --global. */
  readonly items: readonly number[] | undefined;
  /** Used by respond: the position of the player who responds to the guess. */
  readonly responder: number;
  /** For respond: the item of the Show response to check. */
  readonly show: number | undefined;
  /** For respond: check the Skip response. */
  readonly skip: boolean;
  /** The client's position in a whole game; random when left out. */
  readonly position: number | undefined;
  /** Seconds for each main turn; no limit when left out. */
  readonly "turn-time": number | undefined;
  /** Seconds for each response; the turn time when left out. */
  readonly "response-time": number | undefined;
};

/** The options of every command but scale. */
export type CommandOptions = SizeOptions<number> & OtherOptions;
/** The options of scale: one game for each combination of sizes. */
export type ScaleOptions = SizeOptions<readonly number[]> & OtherOptions;
export type CommandLine = {
  /** "shell" when no command is given. */
  readonly command: string;
  readonly options: CommandOptions | ScaleOptions;
};

/** Reads the word after an option. It is undefined when the line ends there. */
type Reader<Read> = (name: string, word: string | undefined) => Read;
/** Each option by its name on the command line, with what its word sets. */
type OptionReaders<Options> = Readonly<
  Record<string, Reader<Partial<Options>>>
>;

const SCALE_COMMAND = "scale";
const EMPTY_LIST = "[]";
const DEFAULT_SIZES: SizeOptions<number> = {
  global: 10,
  "final-answer-set": 3,
  players: 4,
  "player-set": 1,
};
const DEFAULT_OTHERS: OtherOptions = {
  flow: "final-answer",
  answer: "correct",
  response: "valid",
  subsets: "",
  find: "",
  responder: 1,
  show: undefined,
  position: undefined,
  "turn-time": undefined,
  "response-time": undefined,
  seed: undefined,
  debug: false,
  keys: false,
  raw: false,
  skip: false,
  correct: undefined,
  finalAnswer: undefined,
  held: undefined,
  others: undefined,
  guessed: undefined,
  items: undefined,
};

/** The options that take no word after them. */
const FLAGS: Readonly<Record<string, Partial<OtherOptions>>> = {
  debug: { debug: true },
  keys: { keys: true },
  raw: { raw: true },
  skip: { skip: true },
};
/** They read the same in every command: a single number is never a list, not even for scale. */
const OTHER_READERS: OptionReaders<OtherOptions> = {
  answer: (_name, word) => ({ answer: word ?? "" }),
  flow: (_name, word) => ({ flow: word ?? "" }),
  response: (_name, word) => ({ response: word ?? "" }),
  subsets: (_name, word) => ({ subsets: word ?? "" }),
  find: (_name, word) => ({ find: word ?? "" }),
  seed: (name, word) => ({ seed: wholeNumber(name, word) }),
  responder: (name, word) => ({ responder: wholeNumber(name, word) }),
  show: (name, word) => ({ show: wholeNumber(name, word) }),
  position: (name, word) => ({ position: wholeNumber(name, word) }),
  "turn-time": (name, word) => ({ "turn-time": readTime(name, word) }),
  "response-time": (name, word) => ({ "response-time": readTime(name, word) }),
  correct: (name, word) => ({ correct: wholeNumbers(name, word) }),
  "final-answer": (name, word) => ({ finalAnswer: wholeNumbers(name, word) }),
  held: (name, word) => ({ held: wholeNumbers(name, word) }),
  others: (name, word) => ({ others: wholeNumbers(name, word) }),
  guessed: (name, word) => ({ guessed: wholeNumbers(name, word) }),
  items: (name, word) => ({ items: wholeNumbers(name, word) }),
};

/**
 * @example
 * parseCommandLine(["scenario", "--global", "5"]).options.global; // 5
 *
 * @param words The arguments after the program name.
 * @throws {Error} For an unknown option or a value that is not a whole number.
 */
export function parseCommandLine(words: readonly string[]): CommandLine {
  const [first, ...rest] = words;
  if (first === undefined || first.startsWith("--")) {
    return { command: "shell", options: readOptions(words) };
  }
  const options =
    first === SCALE_COMMAND ? readScaleOptions(rest) : readOptions(rest);
  return { command: first, options };
}

/**
 * Splits a line typed in the shell into words.
 *
 * @example
 * splitLine("scale --seed 3"); // ["scale", "--seed", "3"]
 */
export function splitLine(line: string): readonly string[] {
  return line.trim().split(/\s+/).filter(Boolean);
}

/**
 * @example
 * defaultOptions().players; // 4
 */
export function defaultOptions(): CommandOptions {
  return { ...DEFAULT_SIZES, ...DEFAULT_OTHERS };
}

/**
 * Tells the options of a scale run, whose sizes are lists, from the others.
 *
 * @example
 * isForScale(parseCommandLine(["scale"]).options); // true
 */
export function isForScale(
  options: CommandOptions | ScaleOptions,
): options is ScaleOptions {
  return typeof options.global !== "number";
}

function readOptions(words: readonly string[]): CommandOptions {
  return readWords(words, defaultOptions(), sizeReaders(wholeNumber));
}

function readScaleOptions(words: readonly string[]): ScaleOptions {
  const sizes = {
    global: [DEFAULT_SIZES.global],
    "final-answer-set": [DEFAULT_SIZES["final-answer-set"]],
    players: [DEFAULT_SIZES.players],
    "player-set": [DEFAULT_SIZES["player-set"]],
  };
  const defaults = { ...sizes, ...DEFAULT_OTHERS };
  return readWords(words, defaults, sizeReaders(wholeNumbers));
}

function sizeReaders<Size>(
  read: Reader<Size>,
): OptionReaders<SizeOptions<Size>> {
  return {
    global: (name, word) => ({ global: read(name, word) }),
    "final-answer-set": (name, word) => ({
      "final-answer-set": read(name, word),
    }),
    players: (name, word) => ({ players: read(name, word) }),
    "player-set": (name, word) => ({ "player-set": read(name, word) }),
  };
}

/**
 * @param words Pairs of "--name value", plus the flags, such as "--debug".
 * @param defaults What an option that is left out has.
 * @param sizes How this command reads its sizes.
 */
function readWords<Size>(
  words: readonly string[],
  defaults: SizeOptions<Size> & OtherOptions,
  sizes: OptionReaders<SizeOptions<Size>>,
): SizeOptions<Size> & OtherOptions {
  const left = [...words];
  const readers: OptionReaders<SizeOptions<Size> & OtherOptions> = {
    ...OTHER_READERS,
    ...sizes,
  };
  let options = defaults;
  for (let word = left.shift(); word !== undefined; word = left.shift()) {
    const name = word.startsWith("--") ? word.slice(2) : "";
    const flag = ownValue(FLAGS, name);
    const set = flag ?? readerOf(readers, name, word)(name, left.shift());
    options = { ...options, ...set };
  }
  return options;
}

/** @throws {Error} When the word is not a known option. */
function readerOf<Options>(
  readers: OptionReaders<Options>,
  name: string,
  word: string,
): Reader<Partial<Options>> {
  const read = ownValue(readers, name);
  if (read === undefined) {
    throw new Error(text("errors.unknownOption", { word }));
  }
  return read;
}

/** @param word Comma separated, such as "1,3,9", or "[]". */
function wholeNumbers(
  name: string,
  word: string | undefined,
): readonly number[] {
  if (word === EMPTY_LIST) {
    return [];
  }
  return (word ?? "").split(",").map((part) => wholeNumber(name, part));
}

/** @throws {Error} When the word is not a whole number. */
function wholeNumber(name: string, word: string | undefined): number {
  if (!/^-?\d+$/.test(word ?? "")) {
    throw new Error(text("errors.expectedWholeNumber", { name, value: word }));
  }
  return Number(word);
}
