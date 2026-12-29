// The names the pseudocode defines: records and functions written inside its
// code fences.

export type SpecName = {
  readonly name: string;
  readonly kind: "function" | "record";
};

const DEFINITION = /^\s*(function|record)\s+([A-Za-z_]\w*)/;
const FENCE = "```";

/** @returns What a line of pseudocode defines, or null. */
function definedIn(line: string): SpecName | null {
  const [, kind, name] = line.match(DEFINITION) ?? [];
  return name === undefined
    ? null
    : { name, kind: kind === "function" ? "function" : "record" };
}

/**
 * @example
 * parseSpecNames("```\nfunction createSubset(g):\n```"); // [{ name: "createSubset", kind: "function" }]
 *
 * @param markdown A prototype module file.
 * @returns Each name once, in document order. Text outside code
 *   fences is prose and is not read.
 */
export function parseSpecNames(markdown: string): readonly SpecName[] {
  const found: SpecName[] = [];
  let inFence = false;
  for (const line of markdown.split("\n")) {
    if (line.startsWith(FENCE)) {
      inFence = !inFence;
      continue;
    }
    const defined = inFence ? definedIn(line) : null;
    if (defined && !found.some(({ name }) => name === defined.name)) {
      found.push(defined);
    }
  }
  return found;
}
