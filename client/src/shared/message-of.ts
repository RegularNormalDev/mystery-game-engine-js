/**
 * What an error says. JavaScript can throw anything, not only an Error.
 *
 * @example
 * messageOf(new Error("no such option")); // "no such option"
 */
export function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
