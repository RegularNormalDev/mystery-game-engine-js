#!/usr/bin/env node
// Prints the CI report as Markdown. The workflow downloads every job's results
// into one folder and passes step outcomes as environment variables.
//
// Usage: node scripts/ci-report.ts <results folder>
import { readFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import { buildReport } from "./ci-report/markdown.ts";
import {
  duplicationCounts,
  eslintCounts,
  lineCoverage,
  parseJUnit,
} from "./ci-report/results.ts";
import type { SuiteResult } from "./ci-report/markdown.ts";
import type { DuplicationCounts, EslintCounts } from "./ci-report/results.ts";
import type { ReviewConfig } from "./review-evidence/collect.ts";

const CHECKS: readonly (readonly [name: string, variable: string])[] = [
  ["Formatting", "FORMAT_OUTCOME"],
  ["Types", "TYPES_OUTCOME"],
  ["Lint", "LINT_OUTCOME"],
  ["Duplication", "DUPLICATES_OUTCOME"],
];
const SUITES: readonly (readonly [
  name: string,
  junitFile: string,
  lcovFile: string | null,
])[] = [
  ["Engine unit", "engine.xml", "engine.lcov"],
  ["Client unit", "client.xml", "client.lcov"],
  ["Scripts unit", "scripts.xml", null],
  ["End to end", "e2e.xml", null],
];

/** @returns Null when the file does not exist. */
async function readOptional(path: string): Promise<string | null> {
  return readFile(path, "utf8").catch(() => null);
}

async function readSuites(folder: string): Promise<readonly SuiteResult[]> {
  return Promise.all(
    SUITES.map(async ([name, junitFile, lcovFile]) => {
      const junit = await readOptional(join(folder, junitFile));
      const lcov = lcovFile && (await readOptional(join(folder, lcovFile)));
      return {
        name,
        cases: junit === null ? null : parseJUnit(junit),
        coverage: lcov ? lineCoverage(lcov) : null,
      };
    }),
  );
}

async function readEslint(
  folder: string,
): Promise<Omit<EslintCounts, "byRule"> | null> {
  const text = await readOptional(join(folder, "eslint.json"));
  if (text === null) {
    return null;
  }
  const { errors, warnings } = eslintCounts(text);
  return { errors, warnings };
}

async function readDuplication(
  folder: string,
): Promise<DuplicationCounts | null> {
  const text = await readOptional(join(folder, "jscpd-report.json"));
  if (text === null) {
    return null;
  }
  return duplicationCounts(text);
}

const MODULES_FILE = join(
  dirname(fileURLToPath(import.meta.url)),
  "../review/modules.json",
);

/** The case IDs of each spec that no client can reach, for the report. */
async function readUnreachable(): Promise<Record<string, readonly string[]>> {
  const { modules }: ReviewConfig = JSON.parse(
    await readFile(MODULES_FILE, "utf8"),
  );
  return Object.fromEntries(
    modules.map(({ name, clientUnreachable = {} }) => [
      name,
      Object.keys(clientUnreachable),
    ]),
  );
}

const folder = process.argv[2] ?? "results";
const report = buildReport({
  checks: CHECKS.map(([name, variable]) => ({
    name,
    outcome: process.env[variable] ?? "not run",
  })),
  suites: await readSuites(folder),
  eslint: await readEslint(folder),
  duplication: await readDuplication(folder),
  runUrl: process.env.RUN_URL ?? "",
  unreachable: await readUnreachable(),
});
process.stdout.write(`${report}\n`);
