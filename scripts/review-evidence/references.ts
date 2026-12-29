// Finds which test cases a test file names. A test names a case when a quoted
// string starts with its ID, as in test("T1 the smallest subset", ...),
// ["I3 an empty subset", ...] or { id: "GI4" }. A story test, one game that
// shows several cases, starts with all their IDs: "S1 M1 V2 a guess" or
// "T6, T7 and T8 a guess". Comments and IDs in the middle of a sentence do not
// count.
import { captured } from "../captured.ts";

const ID = String.raw`[A-Z]{1,2}\d+`;
const SEPARATOR = String.raw`(?:, | and | )`;
const CASE_REFERENCE = new RegExp(
  String.raw`["'\`](${ID}(?:${SEPARATOR}${ID})*)(?=[\s:"'\`])`,
  "g",
);

/**
 * @example
 * [...findCaseReferences('test("T1 a case", () => {})')]; // ["T1"]
 *
 * @param source The text of a test file.
 * @returns The case IDs it names.
 */
export function findCaseReferences(source: string): Set<string> {
  return new Set(
    captured(source, CASE_REFERENCE).flatMap((ids) =>
      ids.split(new RegExp(SEPARATOR)),
    ),
  );
}
