// The time limits a person picks by name: the menu offers only these, and the
// command line takes their names as well as plain seconds.
import { text } from "../view/texts.js";

/**
 * In menu order, from no limit to the fastest.
 *
 * @type {ReadonlyArray<{ name: string, seconds: number | undefined }>}
 */
export const TIME_PRESETS = Object.freeze([
  { name: "off", seconds: undefined },
  { name: "slow", seconds: 120 },
  { name: "medium", seconds: 60 },
  { name: "fast", seconds: 30 },
  { name: "turbo", seconds: 15 },
]);

const PRESET_TEXTS = new Map([
  ["off", "timePresets.off"],
  ["slow", "timePresets.slow"],
  ["medium", "timePresets.medium"],
  ["fast", "timePresets.fast"],
  ["turbo", "timePresets.turbo"],
]);

/**
 * A time limit in words: its preset and how long it is.
 *
 * @example
 * describeTime(60); // "medium · 60 seconds"
 * describeTime(45); // "45 seconds"
 *
 * @param {number | undefined} seconds Undefined for no limit.
 * @returns {string}
 */
export function describeTime(seconds) {
  const preset = TIME_PRESETS.find((each) => each.seconds === seconds);
  return preset === undefined
    ? text("timePresets.seconds", { seconds })
    : text(PRESET_TEXTS.get(preset.name));
}

/**
 * @example
 * readTime("turn-time", "fast"); // 30
 * readTime("turn-time", "45"); // 45
 *
 * @param {string} name The option, for the error.
 * @param {string | undefined} word A preset name or whole seconds.
 * @returns {number | undefined} Undefined for "off".
 * @throws {Error} When the word is neither.
 */
export function readTime(name, word) {
  const value = word ?? "";
  const preset = TIME_PRESETS.find((each) => each.name === value.toLowerCase());
  if (preset !== undefined) {
    return preset.seconds;
  }
  if (!/^\d+$/.test(value)) {
    throw new Error(text("errors.expectedTime", { name, value }));
  }
  return Number(value);
}
