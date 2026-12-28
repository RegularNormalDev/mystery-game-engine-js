// Reads one entry of a list that must be there, so a wrong index stops here
// and not later, as an undefined value.

/**
 * @example
 * entryAt(["Play", "Exit"], 1); // "Exit"
 *
 * @throws {Error} When the list has no entry at this index.
 */
export function entryAt<Entry>(list: readonly Entry[], index: number): Entry {
  const entry = list[index];
  if (entry === undefined) {
    throw new Error(
      `no entry at this index: expected 0 to ${list.length - 1}, got ${index}`,
    );
  }
  return entry;
}
