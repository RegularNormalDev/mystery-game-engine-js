// Debugging output is structured JSON on stderr, so it never mixes with the
// plain text a player reads on stdout.

export type DebugLog = (
  event: string,
  fields?: Record<string, unknown>,
) => void;

/**
 * @example
 * const debugLog = createDebugLog(true, (line) => process.stderr.write(line));
 * debugLog("scenario.result", { status: "Completed" });
 *
 * @returns Does nothing when not enabled.
 */
export function createDebugLog(
  enabled: boolean,
  writeLine: (line: string) => void,
): DebugLog {
  if (!enabled) {
    return () => {};
  }
  return (event, fields = {}) => {
    const entry = { time: new Date().toISOString(), event, ...fields };
    writeLine(`${JSON.stringify(entry)}\n`);
  };
}
