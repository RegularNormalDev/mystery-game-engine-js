// Paces the output of a round, so a person can follow it: a pause before
// each paragraph of turns, and lines typed out. Its speed is a setting of the
// home menu; it is off on pipes and in most tests. See client/CLAUDE.md, "Entry".
import { EMOJI_MARKERS, PLAIN_MARKERS, SPINNER_FRAMES } from "./markers.js";
import { text } from "./texts.js";

const TURN_PAUSE_MS = 500;
const CHARACTER_MS = 12;
const LINE_CAP_MS = 400;
const SPINNER_FRAME_MS = 80;
const THINKING_FRAMES = 12;
const CLIMAX_FRAMES = 18;
const REDRAW_LINE = "\r\u001b[K";
const STEP_INDENT = "  ";
const NO_ALLOWANCE = Object.freeze({ turn: 0, response: 0 });

/**
 * One line of a revealed turn, such as a response to a guess.
 *
 * @typedef {object} RevealStep
 * @property {keyof import("./markers.js").Markers} marker
 * @property {string} text
 * @property {string | null} thinking What the line says while the player
 *   thinks; null for a line that comes at once, such as the client's own.
 * @property {boolean} [climax] Thinks longer: an item shown, a verdict.
 */
/**
 * @typedef {object} TimeAllowance Whole seconds.
 * @property {number} turn Added to the time of each main turn.
 * @property {number} response Added to the time to respond to a guess.
 */
/**
 * @typedef {object} Animation
 * @property {boolean} enabled Things move and wait: pauses, typing, spinners.
 * @property {boolean} lists A turn is a head and a list of marked lines, for
 *   a person to read; false for the one line scripts read.
 * @property {import("./markers.js").Markers} markers
 * @property {() => Promise<void>} pause Waits before a paragraph.
 * @property {(terminal: import("../../program/commands.js").Terminal, line: string) => Promise<void>} typeLine
 *   Prints one line, typed out when enabled.
 * @property {(terminal: import("../../program/commands.js").Terminal, step: RevealStep) => Promise<void>} reveal
 *   Prints a step with its marker: when enabled, after a spinner while the
 *   player thinks.
 * @property {(players: number) => TimeAllowance} allowance The seconds the
 *   animation may take between two prompts of the client, for that many
 *   players: added to the time limits, so it never eats the client's time.
 * @property {(terminal: import("../../program/commands.js").Terminal, deciding: string, head: string) => Promise<void>} decide
 *   Prints the head of a bot's turn: when enabled, after a spinner while
 *   the bot decides.
 */

/**
 * The animation a person reads at the chosen speed: still when it is off.
 *
 * @param {{ speed: number, emoji: boolean }} chosen
 * @param {(ms: number) => Promise<void>} sleep
 * @returns {Animation}
 */
function animationFor({ speed, emoji }, sleep) {
  const markers = emoji ? EMOJI_MARKERS : PLAIN_MARKERS;
  return speed === 0
    ? stillAnimation(markers)
    : createAnimation({ speed, sleep, markers });
}

/**
 * The speeds, as how many times slower than the fastest: in menu order, so
 * Right goes faster. 0 is off.
 */
export const ANIMATION_SPEEDS = Object.freeze([0, 4, 2, 1]);
export const DEFAULT_SPEED = 2;

const SPEED_NAMES = new Map([
  ["off", 0],
  ["slow", 4],
  ["normal", 2],
  ["fast", 1],
]);
const SPEED_TEXTS = new Map([
  [0, "animationSpeeds.off"],
  [4, "animationSpeeds.slow"],
  [2, "animationSpeeds.normal"],
  [1, "animationSpeeds.fast"],
]);

/**
 * @param {number} ms
 * @returns {Promise<void>}
 */
const realSleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Nothing moves or waits, and each turn is one line: pipes, scripts, tests.
 *
 * @type {Animation}
 */
export const NO_ANIMATION = stillOutput(PLAIN_MARKERS, false);

/**
 * Animation off on a terminal a person reads: the turns are listed with
 * their markers, as when animated, but at once, without spinners or pauses.
 *
 * @example
 * stillAnimation(EMOJI_MARKERS).lists; // true
 *
 * @param {import("./markers.js").Markers} markers
 * @returns {Animation}
 */
export function stillAnimation(markers) {
  return stillOutput(markers, true);
}

/**
 * @param {import("./markers.js").Markers} markers
 * @param {boolean} lists
 * @returns {Animation}
 */
function stillOutput(markers, lists) {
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
 * @param {string | undefined} word off, slow, normal or fast.
 * @returns {number} The speed; Normal for any other word.
 */
export function speedOf(word) {
  return SPEED_NAMES.get((word ?? "").toLowerCase()) ?? DEFAULT_SPEED;
}

/**
 * @example
 * describeSpeed(2); // "normal"
 *
 * @param {number} speed
 * @returns {string}
 */
export function describeSpeed(speed) {
  return text(SPEED_TEXTS.get(speed));
}

/**
 * @example
 * const animation = createAnimation({ speed: 2 });
 * await animation.pause();
 * await animation.typeLine(terminal, "Winner: player 2");
 *
 * @param {{ speed: number, sleep?: (ms: number) => Promise<void>, markers?: import("./markers.js").Markers }} options
 *   speed: times slower than the fastest; 0 is no animation. markers: emoji
 *   by default.
 * @returns {Animation}
 */
export function createAnimation({
  speed,
  sleep = realSleep,
  markers = EMOJI_MARKERS,
}) {
  if (speed === 0) {
    return NO_ANIMATION;
  }
  return movingAnimation({ speed, sleep, markers });
}

/**
 * @param {{ speed: number, sleep: (ms: number) => Promise<void>, markers: import("./markers.js").Markers }} pace
 * @returns {Animation}
 */
function movingAnimation(pace) {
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

/**
 * @param {import("../../program/commands.js").Terminal} terminal
 * @param {RevealStep} step
 * @param {{ speed: number, sleep: (ms: number) => Promise<void>, markers: import("./markers.js").Markers }} pace
 */
async function reveal(terminal, step, pace) {
  if (step.thinking !== null) {
    const frames = step.climax ? CLIMAX_FRAMES : THINKING_FRAMES;
    const spinning = { indent: STEP_INDENT, line: step.thinking, frames };
    await spin(terminal, spinning, pace);
    terminal.write(REDRAW_LINE);
  }
  await typeOut(terminal, stepLine(step, pace.markers), pace.speed, pace.sleep);
}

/**
 * @param {RevealStep} step
 * @param {import("./markers.js").Markers} markers
 * @returns {string} The line, indented under its turn, after its marker.
 */
function stepLine({ marker, text: line }, markers) {
  return `${STEP_INDENT}${markers[marker]} ${line}`;
}

/**
 * @param {import("../../program/commands.js").Terminal} terminal
 * @param {string} deciding
 * @param {string} head
 * @param {{ speed: number, sleep: (ms: number) => Promise<void>, markers: import("./markers.js").Markers }} pace
 */
async function decide(terminal, deciding, head, pace) {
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
 *
 * @param {number} players
 * @param {number} speed
 * @returns {TimeAllowance}
 */
function allowanceOf(players, speed) {
  if (players < 2) {
    return NO_ALLOWANCE;
  }
  const head =
    TURN_PAUSE_MS + (THINKING_FRAMES * SPINNER_FRAME_MS + LINE_CAP_MS);
  const step = (frames) => frames * SPINNER_FRAME_MS + LINE_CAP_MS;
  const turn = (head + (players - 1) * step(CLIMAX_FRAMES)) * (players - 1);
  const response = head + (players - 2) * step(THINKING_FRAMES);
  const seconds = (ms) => Math.ceil((ms * speed) / 1000);
  return { turn: seconds(turn), response: seconds(response) };
}

/**
 * A loading spinner before a line that thinks or decides, redrawn in place.
 *
 * @param {import("../../program/commands.js").Terminal} terminal
 * @param {{ indent: string, line: string, frames: number }} spinning
 * @param {{ speed: number, sleep: (ms: number) => Promise<void>, markers: import("./markers.js").Markers }} pace
 */
async function spin(terminal, { indent, line, frames }, pace) {
  const { speed, sleep, markers } = pace;
  for (let frame = 0; frame < frames; frame += 1) {
    const spinner = SPINNER_FRAMES[frame % SPINNER_FRAMES.length];
    terminal.write(
      `${REDRAW_LINE}${indent}${spinner} ${markers.thinking} ${line}`,
    );
    await sleep(SPINNER_FRAME_MS * speed);
  }
}

/**
 * The speed the person chose for this run: the one place it changes.
 *
 * @example
 * const setting = createAnimationSetting(DEFAULT_SPEED, { emoji: true });
 * setting.setSpeed(4);
 * await setting.current().pause(); // 2 seconds
 *
 * @param {number} speed
 * @param {{ emoji?: boolean, sleep?: (ms: number) => Promise<void> }} [options]
 *   emoji: on by default; off uses the plain markers.
 * @returns {{ speed: () => number, setSpeed: (speed: number) => void, emoji: () => boolean, setEmoji: (on: boolean) => void, current: () => Animation }}
 */
export function createAnimationSetting(
  speed,
  { emoji = true, sleep = realSleep } = {},
) {
  const chosen = { speed, emoji };
  const build = () => animationFor(chosen, sleep);
  let animation = build();
  const change = (key, value) => {
    chosen[key] = value;
    animation = build();
  };
  return {
    speed: () => chosen.speed,
    setSpeed: (next) => change("speed", next),
    emoji: () => chosen.emoji,
    setEmoji: (on) => change("emoji", on),
    current: () => animation,
  };
}

/**
 * Each character waits the same time, short enough that the whole line
 * takes no more than the cap.
 *
 * @param {import("../../program/commands.js").Terminal} terminal
 * @param {string} line
 * @param {number} speed
 * @param {(ms: number) => Promise<void>} sleep
 */
async function typeOut(terminal, line, speed, sleep) {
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
