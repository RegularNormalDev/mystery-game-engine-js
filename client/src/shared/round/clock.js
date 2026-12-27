// The real time, for the time limits of a game. The engine never reads a
// clock: the client passes it the time (engine/CLAUDE.md).

/**
 * @example
 * secondsNow(); // 1798243200.123
 *
 * @returns {number} Seconds since 1970, with fractions.
 */
export function secondsNow() {
  return Date.now() / 1000;
}
