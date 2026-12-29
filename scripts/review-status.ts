#!/usr/bin/env node
// Says whether results/review.md can be relied on for the code as it is now.
// Exit code 0 only when the report is fresh, approves, and has no open question.
//
// Usage: node scripts/review-status.ts
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import { describeStatus, reportStatus } from "./review/report.ts";
import { currentFingerprint } from "./review-evidence/working-tree.ts";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");

/** @returns The saved report, or null when there is none. */
function savedReport(): string | null {
  try {
    return readFileSync(join(ROOT, "results", "review.md"), "utf8");
  } catch {
    return null;
  }
}

const status = reportStatus(savedReport(), currentFingerprint(ROOT));
process.stdout.write(`${describeStatus(status)}\n`);
process.exitCode = status.ready ? 0 : 1;
