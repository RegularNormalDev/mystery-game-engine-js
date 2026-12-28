// What the invalid-input cases expect: `Invalid`, with a reason.
import assert from "node:assert/strict";

/**
 * The reason of a result that must be `Invalid`. Fails the test on any other
 * status, so a case checks both, as the prototype writes them.
 *
 * @example
 * invalidReason(validateGameSettings(settings)); // "at least 2 players are needed"
 *
 * @param {{ status: string, reason?: string }} result
 * @returns {string | undefined}
 */
export function invalidReason(result) {
  assert.equal(result.status, "Invalid", JSON.stringify(result));
  return result.reason;
}
