// Looks up names a user typed. A plain record also answers to the names
// every object inherits, such as "constructor", which nobody defined.

/**
 * @example
 * ownValue({ skip: 1 }, "toString"); // undefined
 *
 * @returns Only what the record itself holds.
 */
export function ownValue<Value>(
  record: Record<string, Value>,
  name: string,
): Value | undefined {
  return Object.hasOwn(record, name) ? record[name] : undefined;
}
