#!/usr/bin/env node
// Prints the CI report as Markdown. The workflow downloads every job's results
// into one folder and passes step outcomes as environment variables. What the
// report shows is in the ci-report.json of the repository it runs in, so
// another repository can use this script too.
//
// Usage, from the root of the repository: node scripts/ci-report.ts <results folder>
import { readFile } from "node:fs/promises";
import { join } from "node:path";

import { buildReport } from "./ci-report/markdown.ts";
import {
  duplicationCounts,
  eslintCounts,
  lineCoverage,
  parseJUnit,
} from "./ci-report/results.ts";
import type {
  Evidence,
  EvidenceSection,
  SuiteResult,
} from "./ci-report/markdown.ts";
import type { DuplicationCounts, EslintCounts } from "./ci-report/results.ts";
import type { ReviewConfig } from "./review-evidence/collect.ts";

const CHECKS: readonly (readonly [name: string, variable: string])[] = [
  ["Formatting", "FORMAT_OUTCOME"],
  ["Types", "TYPES_OUTCOME"],
  ["Lint", "LINT_OUTCOME"],
  ["Duplication", "DUPLICATES_OUTCOME"],
];
const SETTINGS_FILE = "ci-report.json";

/** The contents of ci-report.json. Its paths start at the repository root. */
type Settings = {
  /** The files of each suite, in the results folder. */
  readonly suites: readonly {
    readonly name: string;
    readonly junit: string;
    readonly lcov?: string;
  }[];
  /** Left out when the repository shows no evidence. */
  readonly evidence?: {
    readonly sections: readonly EvidenceSection[];
    /** A file with `modules`, as in review/modules.json. */
    readonly unreachableIn: string;
    readonly reasonsIn: string;
  };
};

/** @returns Null when the file does not exist. */
async function readOptional(path: string): Promise<string | null> {
  return readFile(path, "utf8").catch(() => null);
}

async function readSuites(
  folder: string,
  suites: Settings["suites"],
): Promise<readonly SuiteResult[]> {
  return Promise.all(
    suites.map(async ({ name, junit: junitFile, lcov: lcovFile }) => {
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

/** The case IDs of each spec that no client can reach. */
async function readUnreachable(path: string): Promise<Evidence["unreachable"]> {
  const { modules }: Pick<ReviewConfig, "modules"> = JSON.parse(
    await readFile(path, "utf8"),
  );
  return Object.fromEntries(
    modules.map(({ name, clientUnreachable = {} }) => [
      name,
      Object.keys(clientUnreachable),
    ]),
  );
}

async function readEvidence({
  evidence,
}: Settings): Promise<{ readonly evidence?: Evidence }> {
  if (evidence === undefined) {
    return {};
  }
  const { sections, reasonsIn, unreachableIn } = evidence;
  const unreachable = await readUnreachable(unreachableIn);
  return { evidence: { sections, reasonsIn, unreachable } };
}

const folder = process.argv[2] ?? "results";
const settings: Settings = JSON.parse(await readFile(SETTINGS_FILE, "utf8"));
const report = buildReport({
  checks: CHECKS.map(([name, variable]) => ({
    name,
    outcome: process.env[variable] ?? "not run",
  })),
  suites: await readSuites(folder, settings.suites),
  eslint: await readEslint(folder),
  duplication: await readDuplication(folder),
  runUrl: process.env.RUN_URL ?? "",
  ...(await readEvidence(settings)),
});
process.stdout.write(`${report}\n`);
