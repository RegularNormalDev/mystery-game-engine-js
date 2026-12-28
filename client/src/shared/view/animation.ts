// Paces the output of a game, so a user can follow it: a pause before
// each paragraph of turns, and lines typed out. Its speed is a setting of the
// home menu; it is off on pipes and in most tests. See client/CLAUDE.md, "Entry".
import { EMOJI_MARKERS, PLAIN_MARKERS, SPINNER_FRAMES } from "./markers.ts";
import { text } from "./texts.ts";
import type { Terminal } from "../../program/commands.js";
import type { Markers } from "./markers.ts";

const TURN_PAUSE_MS = 500;
const CHARACTER_MS = 12;
const LINE_CAP_MS = 400;
const SPINNER_FRAME_MS = 80;
const THINKING_FRAMES = 12;
const CLIMAX_FRAMES = 18;
const REDRAW_LINE = "\r\u001b[K";
const STEP_INDENT = "  ";
const NO_ALLOWANCE = Object.freeze({ turn: 0, response: 0 });

/** What the animation needs of a terminal. */
type Pen = Pick<Terminal, "print" | "write">;

/** 0 is no speed at all: no animation. The markers are emoji by default. */
type PaceOptions = Pick<Pace, "speed"> & Partial<Pace>;

type Pace = {
  /** Times slower than the fastest. */
  readonly speed: number;
  readonly sleep: (ms: number) => Promise<void>;
  readonly markers: Markers;
};

/** One line of a revealed turn, such as a response to a guess. */
export type RevealStep = {
  readonly marker: keyof Markers;
  readonly text: string;
  /**
   * What the line says while the player thinks; null for a line that comes at
   * once, such as the client's own.
   */
  readonly thinking: string | null;
  /** Thinks longer: an item shown, a verdict. */
  readonly climax?: boolean;
};

/** Whole seconds. */
export type TimeAllowance = {
  /** Added to the time of each main turn. */
  readonly turn: number;
  /** Added to the time to respond to a guess. */
  readonly response: number;
};

export type Animation = {
  /** Things move and wait: pauses, typing, spinners. */
  readonly enabled: boolean;
  /**
   * A turn is a head and a list of marked lines, for a user to read; false for
   * the one line scripts read.
   */
  readonly lists: boolean;
  readonly markers: Markers;
  /** Waits before a paragraph. */
  readonly pause: () => Promise<void>;
  /** Prints one line, typed out when enabled. */
  readonly typeLine: (terminal: Pen, line: string) => Promise<void>;
  /**
   * Prints a step with its marker: when enabled, after a spinner while the
   * player thinks.
   */
  readonly reveal: (terminal: Pen, step: RevealStep) => Promise<void>;
  /**
   * The seconds the animation may take between two prompts of the client, for
   * that many players: added to the time limits, so it never eats the client's
   * time.
   */
  readonly allowance: (players: number) => TimeAllowance;
  /**
   * Prints the head of a bot's turn: when enabled, after a spinner while the
   * bot decides.
   */
  readonly decide: (
    terminal: Pen,
    deciding: string,
    head: string,
  ) => Promise<void>;
};

/** The animation a user reads at the chosen speed: still when it is off. */
function animationFor(
  { speed, emoji }: { readonly speed: number; readonly emoji: boolean },
  sleep: (ms: number) => Promise<void>,
): Animation {
  const markers = emoji ? EMOJI_MARKERS : PLAIN_MARKERS;
  return speed === 0
    ? stillAnimation(markers)
    : createAnimation({ speed, sleep, markers });
}

/** Each speed, with its name in MYSTERY_ANIMATION and the key of its words. */
const SPEEDS = [
  { speed: 0, name: "off", text: "animationSpeeds.off" },
  { speed: 4, name: "slow", text: "animationSpeeds.slow" },
  { speed: 2, name: "normal", text: "animationSpeeds.normal" },
  { speed: 1, name: "fast", text: "animationSpeeds.fast" },
] as const;

/**
 * The speeds, as how many times slower than the fastest: in menu order, so
 * Right goes faster. 0 is off.
 */
export const ANIMATION_SPEEDS: readonly number[] = SPEEDS.map(
  ({ speed }) => speed,
);
export const DEFAULT_SPEED = 2;

const realSleep = (ms: number): Promise<void> =>
  new Promise((resolve) => setTimeout(resolve, ms));

/** Nothing moves or waits, and each turn is one line: pipes, scripts, tests. */
export const NO_ANIMATION: Animation = stillOutput(PLAIN_MARKERS, false);

/**
 * Animation off on a terminal a user reads: the turns are listed with
 * their markers, as when animated, but at once, without spinners or pauses.
 *
 * @example
 * stillAnimation(EMOJI_MARKERS).lists; // true
 */
export function stillAnimation(markers: Markers): Animation {
  return stillOutput(markers, true);
}

function stillOutput(markers: Markers, lists: boolean): Animation {
  return Object.freeze({
    enabled: false,
    lists,
    markers,
    pause: async () => {},
    typeLine: async (terminal, line) => terminal.print(line),
    decide: async (terminal, deciding, head) => terminal.print(head),
    allowance: () => NO_ALLOWANCE,
    reveal: async (terminal, step) => terminal.print(stepLine(step, markers)),
  });
}

/**
 * @example
 * speedOf(process.env.MYSTERY_ANIMATION); // 4 for "slow"
 *
 * @param word off, slow, normal or fast.
 * @returns The speed; Normal for any other word.
 */
export function speedOf(word: string | undefined): number {
  const name = (word ?? "").toLowerCase();
  return SPEEDS.find((each) => each.name === name)?.speed ?? DEFAULT_SPEED;
}

/**
 * @example
 * describeSpeed(2); // "normal"
 *
 * @throws {Error} When it is not one of ANIMATION_SPEEDS.
 */
export function describeSpeed(speed: number | undefined): string {
  const known = SPEEDS.find((each) => each.speed === speed);
  if (known === undefined) {
    const expected = ANIMATION_SPEEDS.join(", ");
    throw new Error(`unknown speed: expected ${expected}, got ${speed}`);
  }
  return text(known.text);
}

/**
 * @example
 * const animation = createAnimation({ speed: 2 });
 * await animation.pause();
 * await animation.typeLine(terminal, "Winner: player 2");
 */
export function createAnimation({
  speed,
  sleep = realSleep,
  markers = EMOJI_MARKERS,
}: PaceOptions): Animation {
  if (speed === 0) {
    return NO_ANIMATION;
  }
  return movingAnimation({ speed, sleep, markers });
}

function movingAnimation(pace: Pace): Animation {
  const { speed, sleep, markers } = pace;
  return Object.freeze({
    enabled: true,
    lists: true,
    markers,
    pause: () => sleep(TURN_PAUSE_MS * speed),
    typeLine: (terminal, line) => typeOut(terminal, line, speed, sleep),
    reveal: (terminal, step) => reveal(terminal, step, pace),
    allowance: (players) => allowanceOf(players, speed),
    decide: (terminal, deciding, head) =>
      decide(terminal, deciding, head, pace),
  });
}

async function reveal(
  terminal: Pen,
  step: RevealStep,
  pace: Pace,
): Promise<void> {
  if (step.thinking !== null) {
    const frames = step.climax ? CLIMAX_FRAMES : THINKING_FRAMES;
    const spinning = { indent: STEP_INDENT, line: step.thinking, frames };
    await spin(terminal, spinning, pace);
    terminal.write(REDRAW_LINE);
  }
  await typeOut(terminal, stepLine(step, pace.markers), pace.speed, pace.sleep);
}

/** @returns The line, indented under its turn, after its marker. */
function stepLine(
  { marker, text: line }: RevealStep,
  markers: Markers,
): string {
  return `${STEP_INDENT}${markers[marker]} ${line}`;
}

async function decide(
  terminal: Pen,
  deciding: string,
  head: string,
  pace: Pace,
): Promise<void> {
  const spinning = { indent: "", line: deciding, frames: THINKING_FRAMES };
  await spin(terminal, spinning, pace);
  terminal.write(REDRAW_LINE);
  await typeOut(terminal, head, pace.speed, pace.sleep);
}

/**
 * The longest the animation can take between two prompts of the client:
 * every bot's turn before a main turn, at its slowest (each other player
 * thinks as long as the climax); the guess before a response, with the
 * players who skipped it first.
 */
function allowanceOf(players: number, speed: number): TimeAllowance {
  if (players < 2) {
    return NO_ALLOWANCE;
  }
  const head =
    TURN_PAUSE_MS + (THINKING_FRAMES * SPINNER_FRAME_MS + LINE_CAP_MS);
  const step = (frames: number) => frames * SPINNER_FRAME_MS + LINE_CAP_MS;
  const turn = (head + (players - 1) * step(CLIMAX_FRAMES)) * (players - 1);
  const response = head + (players - 2) * step(THINKING_FRAMES);
  const seconds = (ms: number) => Math.ceil((ms * speed) / 1000);
  return { turn: seconds(turn), response: seconds(response) };
}

type Spinning = {
  readonly indent: string;
  readonly line: string;
  /** How long it turns. */
  readonly frames: number;
};

/** A loading spinner before a line that thinks or decides, redrawn in place. */
async function spin(
  terminal: Pen,
  { indent, line, frames }: Spinning,
  pace: Pace,
): Promise<void> {
  const { speed, sleep, markers } = pace;
  for (let frame = 0; frame < frames; frame += 1) {
    const spinner = SPINNER_FRAMES[frame % SPINNER_FRAMES.length];
    terminal.write(
      `${REDRAW_LINE}${indent}${spinner} ${markers.thinking} ${line}`,
    );
    await sleep(SPINNER_FRAME_MS * speed);
  }
}

type SettingOptions = {
  /** On by default; off uses the plain markers. */
  readonly emoji?: boolean;
  readonly sleep?: Pace["sleep"];
};

export type AnimationSetting = {
  readonly speed: () => number;
  readonly setSpeed: (speed: number) => void;
  readonly emoji: () => boolean;
  readonly setEmoji: (on: boolean) => void;
  readonly current: () => Animation;
};

/**
 * The speed the user chose for this run: the one place it changes.
 *
 * @example
 * const setting = createAnimationSetting(DEFAULT_SPEED, { emoji: true });
 * setting.setSpeed(4);
 * await setting.current().pause(); // 2 seconds
 */
export function createAnimationSetting(
  speed: number,
  { emoji = true, sleep = realSleep }: SettingOptions = {},
): AnimationSetting {
  let chosen = { speed, emoji };
  let animation = animationFor(chosen, sleep);
  const change = (next: Partial<typeof chosen>) => {
    chosen = { ...chosen, ...next };
    animation = animationFor(chosen, sleep);
  };
  return {
    speed: () => chosen.speed,
    setSpeed: (next) => change({ speed: next }),
    emoji: () => chosen.emoji,
    setEmoji: (on) => change({ emoji: on }),
    current: () => animation,
  };
}

/**
 * Each character waits the same time, short enough that the whole line
 * takes no more than the cap.
 */
async function typeOut(
  terminal: Pen,
  line: string,
  speed: number,
  sleep: (ms: number) => Promise<void>,
): Promise<void> {
  if (line === "") {
    terminal.print(line);
    return;
  }
  const delay = speed * Math.min(CHARACTER_MS, LINE_CAP_MS / line.length);
  for (const character of line) {
    terminal.write(character);
    await sleep(delay);
  }
  terminal.write("\n");
}
