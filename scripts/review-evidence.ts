#!/usr/bin/env node
// Collects the facts an independent reviewer needs, with no AI involved: the
// same files give the same output. Writes results/review-evidence.tson and
// prints a short summary.
//
// Usage: node scripts/review-evidence.ts
import { spawnSync } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import {
  caseMatrix,
  driftEvidence,
  textReader,
  vocabularyEvidence,
} from "./review-evidence/collect.ts";
import { checkPlan, resultFiles } from "./review-evidence/check-plan.ts";
import { reportsEvidence } from "./review-evidence/reports.ts";
import {
  currentFingerprint,
  workingTreeFiles,
} from "./review-evidence/working-tree.ts";
import type { Signal } from "./review-evidence/banned-words.ts";
import type {
  ReviewConfig,
  VocabularyEvidence,
} from "./review-evidence/collect.ts";
import type { Drift } from "./review-evidence/drift.ts";
import type { ModuleMatrix } from "./review-evidence/matrix.ts";
import type { Reports } from "./review-evidence/reports.ts";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const OUTPUT = join(ROOT, "results", "review-evidence.tson");

type CheckResult = {
  readonly name: string;
  readonly command: string;
  /** Null when a signal ended it. */
  readonly exitCode: number | null;
};

/**
 * Runs each check and records only its exit code. The tools write their own
 * result files, which `reportsEvidence` reads.
 */
function runChecks(options: {
  readonly skipE2e: boolean;
}): readonly CheckResult[] {
  resultFiles().forEach((file) => rmSync(join(ROOT, file), { force: true }));
  mkdirSync(join(ROOT, "results"), { recursive: true });
  const files = workingTreeFiles(ROOT).filter((path) =>
    existsSync(join(ROOT, path)),
  );
  return checkPlan({ ...options, files }).map(
    ({ name, command, args, env }) => {
      process.stdout.write(`running ${name}...\n`);
      const { status } = spawnSync(command, args, {
        cwd: ROOT,
        env: { ...process.env, ...env },
        stdio: "ignore",
      });
      return { name, command: [command, ...args].join(" "), exitCode: status };
    },
  );
}

/**
 * @param path Relative to the repository root.
 * @returns The file's text, or null when it does not exist.
 */
function readOrNullText(path: string): string | null {
  try {
    return readFileSync(join(ROOT, path), "utf8");
  } catch {
    return null;
  }
}

/** @returns One line for the console. */
function matrixLine({
  name,
  total,
  missingEngine,
  missingClient,
}: ModuleMatrix): string {
  const client =
    missingClient === null
      ? "no client evidence"
      : `${missingClient.length} without client evidence`;
  return `${name}: ${total} cases, ${missingEngine.length} without an engine test, ${client}`;
}

/** @returns One line for the console. */
function vocabularyLine({
  termsChecked,
  bannedWords,
}: VocabularyEvidence): string {
  const count = (signal: Signal) =>
    bannedWords.filter((word) => word.signal === signal).length;
  return `vocabulary: ${termsChecked} terms; banned words used: ${count("introduced")} introduced by the code, ${count("shared")} shared with the prototype, ${count("contested")} contested`;
}

/** @returns One line for the console. */
function driftLine({ names, publicNotInSpec, attention }: Drift): string {
  return `spec drift: ${names.length} spec names, ${attention.length} need attention, ${publicNotInSpec.length} public exports the prototype never names`;
}

/** @returns One line for the console. */
function checksLine(checks: readonly CheckResult[], { e2e }: Reports): string {
  const results = checks
    .map(({ name, exitCode }) => `${name} ${exitCode === 0 ? "ok" : "FAILED"}`)
    .join(", ");
  const modules = (e2e?.modules ?? [])
    .map(
      ({ module, tests, passed, cases }) =>
        `${module} ${passed}/${tests} tests (${cases} cases)`,
    )
    .join(", ");
  return `checks: ${results}; e2e evidence: ${modules || "not run"}`;
}

const config: ReviewConfig = JSON.parse(
  textReader(ROOT)("review/modules.json"),
);
const skipE2e = process.argv.includes("--skip-e2e");
const facts = {
  fingerprint: currentFingerprint(ROOT),
  caseMatrix: caseMatrix(ROOT, config),
  vocabulary: vocabularyEvidence(ROOT, config),
  drift: driftEvidence(ROOT, config),
  checks: runChecks({ skipE2e }),
};
// Read after the checks ran: they write the reports.
const evidence = {
  ...facts,
  reports: reportsEvidence(
    readOrNullText,
    config.modules.map(({ name }) => name),
  ),
};
mkdirSync(dirname(OUTPUT), { recursive: true });
writeFileSync(OUTPUT, `${JSON.stringify(evidence, null, 2)}\n`);
const lines = [
  ...evidence.caseMatrix.map(matrixLine),
  vocabularyLine(evidence.vocabulary),
  driftLine(evidence.drift),
  checksLine(evidence.checks, evidence.reports),
  `fingerprint ${evidence.fingerprint} -> results/review-evidence.tson`,
];
process.stdout.write(`${lines.join("\n")}\n`);
