// What the invalid-input cases expect: `Invalid`, with a reason.
import assert from "node:assert/strict";

import { isInvalid } from "../../src/shared/verdict.ts";

/**
 * The reason of a result that must be `Invalid`. Fails the test on any other
 * status, so a case checks both, as the prototype writes them.
 *
 * @example
 * invalidReason(validateGameSettings(settings)); // "at least 2 players are needed"
 */
export function invalidReason(result: unknown): string {
  assert.ok(isInvalid(result), JSON.stringify(result));
  return result.reason;
}
