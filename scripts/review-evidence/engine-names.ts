// The names the engine's code gives: what the package exports, what is
// declared anywhere in the source, and every identifier written (comments
// included).
import { captured } from "../captured.ts";

const BRACED_EXPORT = /export\s*(?:type\s*)?\{([^}]*)\}/g;
const DECLARED_EXPORT =
  /export\s+(?:const|let|var|function\*?|class|type)\s+([\w$]+)/g;
const FUNCTION_CLASS_OR_TYPE =
  /\b(?:function\*?|class|type|interface)\s+([A-Za-z_$][\w$]*)/g;
const CONSTANT = /\b(?:const|let|var)\s+([A-Za-z_$][\w$]*)\s*(?::[^=;]+)?=/g;
const COMMENT_STARTS = ["//", "/*", "*"];
const IDENTIFIER = /[A-Za-z_$][\w$]*/g;

/** @returns True for a line that is only a comment. */
function isCommentLine(line: string): boolean {
  const start = line.trim();
  return COMMENT_STARTS.some((marker) => start.startsWith(marker));
}

/** @returns The code with whole-line comments and trailing // notes removed. */
function withoutComments(source: string): string {
  return source
    .split("\n")
    .filter((line) => !isCommentLine(line))
    .map((line) => line.split("//")[0])
    .join("\n");
}

/**
 * @param list The inside of export { ... }.
 * @returns The exported names, using the alias after "as".
 */
function namesInBraces(list: string): readonly string[] {
  return list
    .split(",")
    .map((item) => (item.split(" as ").at(-1) ?? "").trim())
    .filter(Boolean);
}

/**
 * @example
 * parseIndexExports('export { a, b as c } from "./x.ts";'); // ["a", "c"]
 *
 * @param indexSource The text of the engine's index.ts.
 * @returns The public API, in the order written.
 */
export function parseIndexExports(indexSource: string): readonly string[] {
  const code = withoutComments(indexSource);
  const braced = captured(code, BRACED_EXPORT).flatMap(namesInBraces);
  return [...braced, ...captured(code, DECLARED_EXPORT)];
}

/**
 * @example
 * [...findDeclarations("export function f() {}")]; // ["f"]
 *
 * @returns Names declared as a function, class, type or constant,
 *   anywhere in the file, including inside functions.
 */
export function findDeclarations(source: string): Set<string> {
  const code = withoutComments(source);
  const names = [FUNCTION_CLASS_OR_TYPE, CONSTANT].flatMap((pattern) =>
    captured(code, pattern),
  );
  return new Set(names);
}

/** @returns Every identifier-shaped word, comments included. */
export function identifiersIn(source: string): Set<string> {
  return new Set(source.match(IDENTIFIER) ?? []);
}
