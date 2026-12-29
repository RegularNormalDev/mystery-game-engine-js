#!/usr/bin/env node
// Runs the independent review: collects the evidence (unless it is already
// fresh), then starts the reviewer as a new process with the review prompt, and
// saves its report to results/review.md. The report is tied to the code by a
// fingerprint that this script writes, not the reviewer.
//
// Usage: node scripts/review.ts [--refresh] [--skip-e2e]
//   --refresh   collect the evidence again even if it is fresh
//   --skip-e2e  leave the end-to-end tests out of the evidence
import { spawnSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import { buildPrompt } from "./review/prompt.ts";
import {
  describeStatus,
  extractReport,
  reportStatus,
  stampReport,
  validateReport,
} from "./review/report.ts";
import { runReviewer } from "./review/run-reviewer.ts";
import {
  createSnapshot,
  removeSnapshot,
  snapshotChanged,
} from "./review/snapshot.ts";
import { EVIDENCE_FILE } from "./review-evidence/collect.ts";
import { currentFingerprint } from "./review-evidence/working-tree.ts";
import type { ReviewerConfig } from "./review/run-reviewer.ts";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const REPORT = join(ROOT, "results", "review.md");
const INVALID_REPORT = join(ROOT, "results", "review-invalid.md");

/** @param path Relative to the repository root. */
function readText(path: string): string {
  return readFileSync(join(ROOT, path), "utf8");
}

/** @returns The fingerprint of the saved evidence, or null. */
function evidenceFingerprint(): string | null {
  try {
    return JSON.parse(readText(EVIDENCE_FILE)).fingerprint;
  } catch {
    return null;
  }
}

/**
 * Collects the evidence again unless the saved one belongs to the code as it is.
 *
 * @throws {Error} When the evidence script fails.
 */
function ensureEvidence(flags: readonly string[]): void {
  if (
    !flags.includes("--refresh") &&
    evidenceFingerprint() === currentFingerprint(ROOT)
  ) {
    process.stdout.write("evidence is fresh, reusing it\n");
    return;
  }
  const passThrough = flags.filter((flag) => flag === "--skip-e2e");
  const { status } = spawnSync(
    process.execPath,
    [join(ROOT, "scripts", "review-evidence.ts"), ...passThrough],
    { cwd: ROOT, stdio: "inherit" },
  );
  if (status !== 0) {
    throw new Error("the evidence script failed");
  }
}

/** Whose output it is, and for which code. */
type RunMeta = {
  readonly reviewer: string;
  readonly model: string;
  readonly fingerprint: string;
};

/**
 * Saves the output for inspection and stops.
 *
 * @throws {Error} Always.
 */
function rejectOutput(text: string, reason: string, meta?: RunMeta): never {
  const header = meta
    ? `<!-- review rejected: reviewer=${meta.reviewer} model=${meta.model} fingerprint=${meta.fingerprint} reason=${reason.replace(/-->/g, "")} -->\n\n`
    : "";
  writeFileSync(INVALID_REPORT, header + text);
  throw new Error(
    `${reason}. The reviewer's output is in results/review-invalid.md`,
  );
}

/**
 * Runs the reviewer in a throwaway copy of the repository, so nothing it does
 * can reach the real files.
 *
 * @param fingerprint The code's fingerprint before the run.
 * @returns The report, after the preamble is dropped.
 * @throws {Error} When the reviewer fails or changed the real files.
 */
function askReviewer(
  config: ReviewerConfig,
  prompt: string,
  fingerprint: string,
  meta: RunMeta,
): string {
  const snapshot = createSnapshot(ROOT, [EVIDENCE_FILE]);
  try {
    const { exitCode, output } = runReviewer(config, prompt, snapshot.dir);
    if (currentFingerprint(ROOT) !== fingerprint) {
      rejectOutput(
        output,
        "the reviewer changed the repository's files, so its report cannot be trusted",
        meta,
      );
    }
    if (exitCode !== 0) {
      rejectOutput(output, `the reviewer exited with code ${exitCode}`, meta);
    }
    if (snapshotChanged(snapshot)) {
      process.stdout.write(
        "note: the reviewer changed files in its own copy; the copy is discarded\n",
      );
    }
    return extractReport(output);
  } finally {
    removeSnapshot(snapshot);
  }
}

/** @throws {Error} When the review cannot be completed. */
function main(flags: readonly string[]): void {
  const config: ReviewerConfig = JSON.parse(readText("review/reviewer.json"));
  if (config.command === "") {
    throw new Error(`No reviewer is configured. ${config.setup}`);
  }
  mkdirSync(join(ROOT, "results"), { recursive: true });
  ensureEvidence(flags);
  const fingerprint = currentFingerprint(ROOT);
  if (evidenceFingerprint() !== fingerprint) {
    throw new Error(
      "the code changed while the evidence was collected; run again",
    );
  }
  const reviewer = config.name ?? config.command;
  const model = config.model ?? "default (not set)";
  const meta = { reviewer, model, fingerprint };
  const prompt = buildPrompt(readText("review/reviewer-prompt.md"), {
    fingerprint,
    evidencePath: EVIDENCE_FILE,
  });
  process.stdout.write(
    `asking the reviewer (${reviewer}, model: ${model}) in a copy of the repository, a new process...\n`,
  );
  const report = askReviewer(config, prompt, fingerprint, meta);
  const { valid, problems } = validateReport(report);
  if (!valid) {
    rejectOutput(
      report,
      `the report is not valid (${problems.join("; ")})`,
      meta,
    );
  }
  writeFileSync(
    REPORT,
    stampReport(report, { fingerprint, reviewer, model: config.model }),
  );
  process.stdout.write(
    `${describeStatus(reportStatus(readText("results/review.md"), fingerprint))}\n`,
  );
}

try {
  main(process.argv.slice(2));
} catch (error) {
  process.stderr.write(
    `${error instanceof Error ? error.message : String(error)}\n`,
  );
  process.exitCode = 1;
}
