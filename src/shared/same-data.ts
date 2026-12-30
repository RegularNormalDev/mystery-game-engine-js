// Comparing plain data by its values. node:util has such a function, but the
// Engine also runs in a browser, where it does not exist.

/**
 * True for the same numbers, texts, lists and records. A list keeps its order,
 * and the fields of a record have none: a client may keep a log in a database
 * that gives them back in another one. A field that is undefined is the same as
 * one that is left out, because a written text cannot have it.
 *
 * @example
 * isSameData({ ids: [1, 2] }, { ids: [1, 2] }); // true
 */
export function isSameData(one: unknown, other: unknown): boolean {
  if (one === other) {
    return true;
  }
  if (!isRecord(one) || !isRecord(other)) {
    return false;
  }
  if (Array.isArray(one) !== Array.isArray(other)) {
    return false;
  }
  const keys = new Set([...Object.keys(one), ...Object.keys(other)]);
  return [...keys].every((key) => isSameData(one[key], other[key]));
}

/** A record or a list. */
function isRecord(value: unknown): value is Readonly<Record<string, unknown>> {
  return typeof value === "object" && value !== null;
}
