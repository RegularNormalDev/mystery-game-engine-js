// Reading a list at a place that is known to be in it. Without this, a place
// outside it would give undefined, and the mistake would show up somewhere else.

/**
 * @example
 * entryAt(["a", "b"], 1); // "b"
 *
 * @param index From 0 to one less than the size of the list.
 * @throws {Error} When the list has no entry there.
 */
export function entryAt<T>(list: readonly T[], index: number): T {
  const entry = list[index];
  if (entry === undefined) {
    throw new Error(
      `the list has no entry there: expected a place from 0 to ${list.length - 1}, got ${index}`,
    );
  }
  return entry;
}
