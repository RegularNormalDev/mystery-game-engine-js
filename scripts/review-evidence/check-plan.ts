// The checks a review runs, as data, so the order and the files they write
// are one list. The commands are the ones CI runs.

export type Check = {
  readonly name: string;
  readonly command: string;
  readonly args: readonly string[];
};

/** The files the checks write, relative to the repository root. */
const RESULT_FILES = [
  "results/eslint.json",
  "results/jscpd-report.json",
  "engine/results/engine.xml",
  "engine/results/engine.lcov",
  "results/scripts.xml",
];

/**
 * @example
 * checkPlan({ files: ["a.ts"] }).length; // 6
 *
 * @param options `files` is what git
 *   would commit: the format check covers only those, so a file that is
 *   ignored on this machine, such as editor settings, cannot fail it.
 * @returns In the order they run.
 */
export function checkPlan({
  files,
}: {
  readonly files: readonly string[];
}): readonly Check[] {
  return [
    {
      name: "format",
      command: "npx",
      args: ["prettier", "--check", "--ignore-unknown", ...files],
    },
    { name: "types", command: "npx", args: ["tsc", "--noEmit"] },
    {
      name: "lint",
      command: "npx",
      args: ["eslint", ".", "--format", "json", "-o", "results/eslint.json"],
    },
    { name: "duplicates", command: "npx", args: ["jscpd"] },
    {
      name: "unit engine",
      command: "npm",
      args: ["run", "test:ci", "--prefix", "engine"],
    },
    { name: "unit scripts", command: "npm", args: ["run", "test:scripts:ci"] },
  ];
}

/**
 * @returns Every file a check writes, to remove before a run so an
 *   old result cannot pass for a new one.
 */
export function resultFiles(): readonly string[] {
  return [...RESULT_FILES];
}
