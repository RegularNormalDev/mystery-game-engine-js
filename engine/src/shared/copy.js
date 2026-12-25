// Copies that share nothing a player could change (D64). structuredClone
// cannot copy an action kind or a turn type, because they hold functions.
// Those are frozen, so a copy keeps them as they are.

/**
 * A deep copy of plain records and lists. Frozen values are kept as they are.
 *
 * @example
 * copyOf({ kind: GuessAction, move: [1, 2] }).kind === GuessAction; // true
 *
 * @template T
 * @param {T} value
 * @returns {T}
 */
export function copyOf(value) {
  if (value === null || typeof value !== "object" || Object.isFrozen(value)) {
    return value;
  }
  if (Array.isArray(value)) {
    return value.map(copyOf);
  }
  return Object.fromEntries(
    Object.entries(value).map(([key, entry]) => [key, copyOf(entry)]),
  );
}
