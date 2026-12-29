// Breaks text into lower-case words, so a banned word is found in an
// identifier (dealPlayerSets), in kebab-case (player-set) and in a sentence
// alike.

const LOWER_THEN_UPPER = /([a-z\d])([A-Z])/g;
const ACRONYM_THEN_WORD = /([A-Z])([A-Z][a-z])/g;
const NOT_ALPHANUMERIC = /[^a-z\d]+/;

/**
 * @example
 * splitWords("InvalidFinalAnswer"); // ["invalid", "final", "answer"]
 *
 * @param text An identifier, a phrase or a line of code.
 * @returns The words, lower case, without punctuation.
 */
export function splitWords(text: string): readonly string[] {
  return text
    .replace(LOWER_THEN_UPPER, "$1 $2")
    .replace(ACRONYM_THEN_WORD, "$1 $2")
    .toLowerCase()
    .split(NOT_ALPHANUMERIC)
    .filter(Boolean);
}

/**
 * @example
 * containsPhrase(["the", "hit", "list"], ["hit", "list"]); // true
 *
 * @returns True when the phrase's words appear next to each other,
 *   in order.
 */
export function containsPhrase(
  words: readonly string[],
  phrase: readonly string[],
): boolean {
  if (phrase.length === 0) {
    return false;
  }
  return words.some((_, start) =>
    phrase.every((word, offset) => words[start + offset] === word),
  );
}
