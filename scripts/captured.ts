/**
 * @example
 * captured("a=1 b=2", /(\w)=/g); // ["a", "b"]
 *
 * @param pattern Global, with one group.
 * @returns What the group holds in each match, in order.
 */
export function captured(text: string, pattern: RegExp): readonly string[] {
  return [...text.matchAll(pattern)].flatMap(([, group]) => group ?? []);
}
