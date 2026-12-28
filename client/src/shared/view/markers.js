// The marks in front of the lines of a revealed turn. They are not words, so
// they live here and not in texts.en.json: a translation never carries them.
// Each emoji is one code point that terminals draw as two columns: no
// variation selector, no joiner, no skin tone.

/**
 * @typedef {object} Markers
 * @property {string} thinking Beside the spinner while a player thinks.
 * @property {string} skip
 * @property {string} show
 * @property {string} nobody When every player skipped.
 * @property {string} won
 * @property {string} lost
 */

/** @type {Markers} */
export const EMOJI_MARKERS = Object.freeze({
  thinking: "\u{1F914}",
  skip: "·",
  show: "\u{1F0CF}",
  nobody: "○",
  won: "\u{1F3C6}",
  lost: "\u{1F4A5}",
});

/** @type {Markers} For terminals that draw emoji as boxes. */
export const PLAIN_MARKERS = Object.freeze({
  thinking: "?",
  skip: "·",
  show: "◆",
  nobody: "○",
  won: "+",
  lost: "x",
});

/** A loading spinner: one frame after the other, then again. */
export const SPINNER_FRAMES = Object.freeze([
  "⠋",
  "⠙",
  "⠹",
  "⠸",
  "⠼",
  "⠴",
  "⠦",
  "⠧",
  "⠇",
  "⠏",
]);
