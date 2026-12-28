/**
 * The same list, that a test can change. The types say that nobody changes the
 * lists of a match, but they are gone at run time: the cases about copies
 * check what happens when somebody does it anyway.
 */
export function changeable<T>(list: readonly T[]): T[] {
  // eslint-disable-next-line @typescript-eslint/consistent-type-assertions -- on purpose, see above
  return list as T[];
}
