// How the engine says that an input cannot be used: a value with a reason,
// never a silent fix.

export type Invalid = { readonly status: "Invalid"; readonly reason: string };

export type Check = { readonly status: "Valid" } | Invalid;

/** A test for "broken", and its reason. */
export type Rule<Subject> = readonly [(subject: Subject) => boolean, string];

export const VALID = Object.freeze({ status: "Valid" } as const);

/**
 * @example
 * invalid("duplicate item"); // { status: "Invalid", reason: "duplicate item" }
 */
export function invalid(reason: string): Invalid {
  return { status: "Invalid", reason };
}

/**
 * @example
 * isInvalid(invalid("duplicate item")); // true
 */
export function isInvalid(result: unknown): result is Invalid {
  return (
    typeof result === "object" &&
    result !== null &&
    "status" in result &&
    result.status === "Invalid"
  );
}

/**
 * For a rule that was already checked: the result, which cannot be Invalid
 * here. If it is, that is a mistake in the code, and never hidden.
 *
 * @example
 * neverInvalid(createSubset([1, 2, 3], "FinalAnswerSet", [2])).items; // [2]
 *
 * @throws {Error} When the result is Invalid.
 */
export function neverInvalid<T>(result: T | Invalid): T {
  if (isInvalid(result)) {
    throw new Error(
      `${result.reason}: expected a valid result, got ${JSON.stringify(result)}`,
    );
  }
  return result;
}

/**
 * It never fixes what it checks.
 *
 * @example
 * firstBrokenRule({ finalAnswerSetSize: 0 }, rules).reason;
 *
 * @returns With the first broken rule as the reason.
 */
export function firstBrokenRule<Subject>(
  subject: Subject,
  rules: readonly Rule<Subject>[],
): Check {
  const broken = rules.find(([isBroken]) => isBroken(subject));
  return broken ? invalid(broken[1]) : VALID;
}
