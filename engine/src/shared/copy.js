// Copies that share nothing a player could change (D64). structuredClone
// cannot copy an action kind or a turn type, because they hold functions.
// A kind is known by its identity (a move names one of the game's kinds), so
// a copy keeps any record that holds a function as it is, frozen or not.
// Being frozen is no reason to keep a record: Object.freeze is shallow, so
// the lists inside a frozen record can still change.

/**
 * A deep copy of plain records and lists, frozen or not. Records that hold
 * functions (action kinds, turn types) are kept as they are.
 *
 * @example
 * copyOf({ kind: GuessAction, move: [1, 2] }).kind === GuessAction; // true
 *
 * @template T
 * @param {T} value
 * @returns {T}
 */
export function copyOf(value) {
  if (value === null || typeof value !== "object" || isKept(value)) {
    return value;
  }
  if (Array.isArray(value)) {
    return value.map(copyOf);
  }
  return Object.fromEntries(
    Object.entries(value).map(([key, entry]) => [key, copyOf(entry)]),
  );
}

/**
 * @param {object} value
 * @returns {boolean} True for a record that holds a function: a kind or a
 *   turn type, known by its identity.
 */
function isKept(value) {
  return Object.values(value).some((entry) => typeof entry === "function");
}
