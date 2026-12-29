import assert from "node:assert/strict";
import { describe, test } from "node:test";

import { checkPlan, resultFiles } from "../review-evidence/check-plan.ts";
import { reportsEvidence } from "../review-evidence/reports.ts";

const UNIT_XML = `<testsuites>
  <testcase name="T1 passes" time="0"/>
  <testcase name="T2 fails" time="0"><failure message="x">x</failure></testcase>
  <testcase name="T3 skipped" time="0"><skipped/></testcase>
</testsuites>`;
const reader =
  (files: Record<string, string>): ((path: string) => string | null) =>
  (path) =>
    files[path] ?? null;

describe("reportsEvidence", () => {
  const files = {
    "results/eslint.json": JSON.stringify([
      { errorCount: 0, warningCount: 1, messages: [{ ruleId: "no-console" }] },
    ]),
    "results/jscpd-report.json": JSON.stringify({
      statistics: { total: { clones: 0, percentage: 0 } },
    }),
    "engine/results/engine.xml": UNIT_XML,
    "engine/results/engine.lcov": "SF:a.js\nLF:10\nLH:9\nend_of_record\n",
  };
  const evidence = reportsEvidence(reader(files));

  test("reads the lint and duplication counts", () => {
    assert.deepEqual(evidence.eslint, {
      errors: 0,
      warnings: 1,
      byRule: { "no-console": 1 },
    });
    assert.deepEqual(evidence.duplication, { clones: 0, percentage: 0 });
  });

  test("reads each unit suite with its counts, coverage and failing tests", () => {
    const engine = evidence.unit.find(({ name }) => name === "engine");
    assert.deepEqual(engine, {
      name: "engine",
      passed: 1,
      failed: 1,
      skipped: 1,
      coverage: 90,
      failedCases: ["T2 fails"],
    });
  });

  test("a suite without a results file is reported as missing, not as passing", () => {
    assert.deepEqual(
      evidence.unit.find(({ name }) => name === "scripts"),
      {
        name: "scripts",
        missing: true,
      },
    );
  });

  test("everything is null or missing when nothing was run", () => {
    const empty = reportsEvidence(reader({}));
    assert.equal(empty.eslint, null);
    assert.equal(empty.duplication, null);
    assert.ok(empty.unit.every(({ missing }) => missing));
  });
});

describe("checkPlan", () => {
  test("runs formatting, types, lint, duplication and the two unit suites, in that order", () => {
    assert.deepEqual(
      checkPlan({ files: [] }).map(({ name }) => name),
      ["format", "types", "lint", "duplicates", "unit engine", "unit scripts"],
    );
  });

  test("the format check covers the given files and skips types prettier does not know", () => {
    const format = checkPlan({ files: ["a.js", "b.md"] })[0];
    assert.deepEqual(format?.args, [
      "prettier",
      "--check",
      "--ignore-unknown",
      "a.js",
      "b.md",
    ]);
  });

  test("every result file a check writes is listed, so old ones can be removed first", () => {
    assert.ok(resultFiles().includes("engine/results/engine.xml"));
    assert.ok(resultFiles().includes("results/eslint.json"));
  });
});
