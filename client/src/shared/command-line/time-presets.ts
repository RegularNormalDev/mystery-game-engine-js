// The time limits a user picks by name: the menu offers only these, and the
// command line takes their names as well as plain seconds.
import { text } from "../view/texts.ts";

export type TimePreset = {
  readonly name: string;
  /** Undefined for no limit. */
  readonly seconds: number | undefined;
  /** The key of its words. */
  readonly text: string;
};

/** In menu order, from no limit to the fastest. */
export const TIME_PRESETS: readonly TimePreset[] = Object.freeze([
  { name: "off", seconds: undefined, text: "timePresets.off" },
  { name: "slow", seconds: 120, text: "timePresets.slow" },
  { name: "medium", seconds: 60, text: "timePresets.medium" },
  { name: "fast", seconds: 30, text: "timePresets.fast" },
  { name: "turbo", seconds: 15, text: "timePresets.turbo" },
]);

/**
 * A time limit in words: its preset and how long it is.
 *
 * @example
 * describeTime(60); // "medium · 60 seconds"
 * describeTime(45); // "45 seconds"
 *
 * @param seconds Undefined for no limit.
 */
export function describeTime(seconds: number | undefined): string {
  const preset = TIME_PRESETS.find((each) => each.seconds === seconds);
  return preset === undefined
    ? text("timePresets.seconds", { seconds })
    : text(preset.text);
}

/**
 * @example
 * readTime("turn-time", "fast"); // 30
 * readTime("turn-time", "45"); // 45
 *
 * @param name The option, for the error.
 * @param word A preset name or whole seconds.
 * @returns Undefined for "off".
 * @throws {Error} When the word is neither.
 */
export function readTime(
  name: string,
  word: string | undefined,
): number | undefined {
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
