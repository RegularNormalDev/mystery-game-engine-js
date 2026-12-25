// A deep copy of a match or a sub turn, to check later that a rule did not
// change it. structuredClone cannot copy an action kind, because a kind holds
// functions. A kind is frozen and shared, so the copy keeps it as it is.

/**
 * @template T
 * @param {T} value
 * @returns {T}
 */
export function snapshotOf(value) {
  if (value === null || typeof value !== "object" || Object.isFrozen(value)) {
    return value;
  }
  if (Array.isArray(value)) {
    return value.map(snapshotOf);
  }
  return Object.fromEntries(
    Object.entries(value).map(([key, entry]) => [key, snapshotOf(entry)]),
  );
}
