/**
 * What a test expects to be there: it fails here, and not later on undefined.
 *
 * @example
 * itemAt(terminal.lines, -1); // the last line
 *
 * @param index From the end when negative.
 */
export function itemAt<Item>(
  items: readonly (Item | undefined)[],
  index: number,
): Item {
  const item = items.at(index);
  if (item === undefined) {
    throw new Error(`nothing at ${index} of ${items.length} items`);
  }
  return item;
}
