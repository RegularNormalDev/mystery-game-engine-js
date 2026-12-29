import assert from "node:assert/strict";
import { describe, test } from "node:test";

import {
  duplicationCounts,
  eslintCounts,
  evidenceCases,
  lineCoverage,
  parseJUnit,
  summarize,
} from "../ci-report/results.ts";
import { REPORT_MARKER, buildReport } from "../ci-report/markdown.ts";
import { EVIDENCE_SECTIONS } from "./support/evidence-sections.ts";
import type { Evidence, ReportInput } from "../ci-report/markdown.ts";
import type { TestCaseResult } from "../ci-report/results.ts";

// Shapes as written by node:test's junit reporter and by Playwright.
const NODE_JUNIT = `<?xml version="1.0" encoding="utf-8"?>
<testsuites>
  <testsuite name="game results">
    <testcase name="T1 a correct answer is &quot;Correct&quot;" time="0.001" classname="test"/>
    <testcase name="T2 fails" time="0.001" classname="test">
      <failure type="testCodeFailure" message="boom">boom</failure>
    </testcase>
    <testcase name="T3 skipped" time="0" classname="test"><skipped type="skipped"/></testcase>
  </testsuite>
</testsuites>`;
const PLAYWRIGHT_JUNIT = `<testsuites tests="2" failures="0">
  <testsuite name="test/e2e/final-answer.spec.js">
    <testcase name="final-answer: game results › T1 a correct answer is Correct" classname="final-answer.spec.js" time="0.5">
      <system-out>[[ATTACHMENT|T1 evidence.png]]</system-out>
    </testcase>
    <testcase name="final-answer: invalid input › I3 an empty answer is invalid" classname="final-answer.spec.js" time="0.5"></testcase>
    <testcase name="item-collection: results › T4 the sizes add up" classname="item-collection.spec.js" time="0.5"></testcase>
    <testcase name="item-collection: precondition failures › P1 a Global Item Set of 1 item" classname="item-collection.spec.js" time="0.5"></testcase>
    <testcase name="help lists the commands" classname="web-terminal.spec.js" time="0.4"></testcase>
    <testcase name="guessing-response: results › T3 one match allows only that item" classname="guessing-response.spec.js" time="0.5"></testcase>
    <testcase name="guessing-response: invalid input › I5 Skip when one item matches" classname="guessing-response.spec.js" time="0.5"></testcase>
    <testcase name="guessing-response: scenario › a valid response completes the round" classname="guessing-response.spec.js" time="0.5"></testcase>
    <testcase name="guess: results › T1 a guess of items both other players hold is accepted" classname="guess.spec.js" time="0.5"></testcase>
    <testcase name="guess: match › M1 a guess starts a sub turn" classname="guess.spec.js" time="0.5"></testcase>
    <testcase name="game-settings: settings › C5 V5 the blocks and the time limits" classname="game-settings.spec.js" time="0.5"></testcase>
    <testcase name="game-session: play › S1 S6 a session starts from the seed" classname="game-session.spec.js" time="0.5"></testcase>
    <testcase name="match: play › F1 V10 a new match" classname="match.spec.js" time="0.5"></testcase>
    <testcase name="turn: play › T6 T8 the main turn waits for the responses" classname="turn.spec.js" time="0.5"></testcase>
    <testcase name="sequential-main-turn: play › M4 S1 the turns go around" classname="sequential-main-turn.spec.js" time="0.5"></testcase>
  </testsuite>
</testsuites>`;

describe("results", () => {
  test("parseJUnit reads names and statuses, decoding entities", () => {
    assert.deepEqual(parseJUnit(NODE_JUNIT), [
      { name: 'T1 a correct answer is "Correct"', status: "passed" },
      { name: "T2 fails", status: "failed" },
      { name: "T3 skipped", status: "skipped" },
    ]);
  });

  test("summarize counts each status", () => {
    assert.deepEqual(summarize(parseJUnit(NODE_JUNIT)), {
      passed: 1,
      failed: 1,
      skipped: 1,
    });
  });

  test("lineCoverage adds up LCOV line counts", () => {
    const lcov =
      "SF:a.js\nLF:10\nLH:9\nend_of_record\nSF:b.js\nLF:10\nLH:10\nend_of_record\n";
    assert.equal(lineCoverage(lcov), 95);
  });

  test("lineCoverage of no lines is null", () => {
    assert.equal(lineCoverage(""), null);
  });
});

describe("buildReport", () => {
  const EVIDENCE: Evidence = {
    sections: EVIDENCE_SECTIONS,
    unreachable: {},
    reasonsIn: "review/decisions.md",
  };
  const passingInput: ReportInput = {
    evidence: EVIDENCE,
    checks: [
      { name: "Formatting", outcome: "success" },
      { name: "Lint", outcome: "success" },
    ],
    suites: [
      {
        name: "Engine unit",
        cases: parseJUnit(NODE_JUNIT).slice(0, 1),
        coverage: 98.5,
      },
      {
        name: "End to end",
        cases: parseJUnit(PLAYWRIGHT_JUNIT),
        coverage: null,
      },
    ],
    eslint: { errors: 0, warnings: 0 },
    duplication: { clones: 0, percentage: 0 },
    runUrl: "https://github.com/o/r/actions/runs/1",
  };

  test("starts with the marker so the comment can be updated", () => {
    assert.ok(buildReport(passingInput).startsWith(REPORT_MARKER));
  });

  test("a passing run shows a passing headline, counts and coverage", () => {
    const report = buildReport(passingInput);
    assert.match(report, /## ✅ CI passed/);
    assert.match(report, /\| Engine unit \| ✅ \| 1 \| 0 \| 0 \| 98\.5% \|/);
    assert.match(report, /\| End to end \| ✅ \| 15 \| 0 \| 0 \| - \|/);
    assert.match(report, /ESLint: 0 errors, 0 warnings/);
    assert.match(report, /jscpd: 0 clones \(0%\)/);
  });

  test("lists the final-answer evidence by case ID with a link to the screenshots", () => {
    const report = buildReport(passingInput);
    assert.match(report, /\| T1 \| a correct answer is Correct \| ✅ \|/);
    assert.match(report, /\| I3 \| an empty answer is invalid \| ✅ \|/);
    assert.ok(!report.includes("help lists the commands |"));
    assert.ok(report.includes("(https://github.com/o/r/actions/runs/1)"));
  });

  test("puts the actions first, Final Answer at the top, then item-collection", () => {
    const report = buildReport(passingInput);
    const sections = [...report.matchAll(/^### ✅ (\S+) evidence/gm)].map(
      ([, name]) => name,
    );
    assert.deepEqual(sections, [
      "Final-answer",
      "Guessing-response",
      "Guess",
      "Item-collection",
      "Game-settings",
      "Game-session",
      "Match",
      "Turn",
    ]);
  });

  test("gives each module its own section, ahead of the generic tables", () => {
    const report = buildReport(passingInput);
    const finalAnswer = report.indexOf(
      "### ✅ Final-answer evidence (client side)",
    );
    const guessing = report.indexOf(
      "### ✅ Guessing-response evidence (client side)",
    );
    assert.ok(finalAnswer > 0 && guessing > finalAnswer);
    assert.ok(guessing < report.indexOf("### Code quality"));
    assert.ok(guessing < report.indexOf("### Tests"));
    assert.match(
      report,
      /2 of 2 cases passed\. Each case ran as a `judge` command/,
    );
    assert.match(
      report,
      /2 of 2 cases passed\. Each case ran as a `respond` command/,
    );
  });

  test("says which cases ran as games, with their output, and which as commands", () => {
    const match: TestCaseResult = {
      name: "final-answer: match › F2 a correct answer ends the match",
      status: "passed",
    };
    const e2e = passingInput.suites.find(({ cases }) =>
      cases?.some(({ name }) => name.startsWith("final-answer:")),
    );
    const suites = passingInput.suites.map((suite) =>
      suite === e2e
        ? { ...suite, cases: [...(suite.cases ?? []), match] }
        : suite,
    );
    const report = buildReport({ ...passingInput, suites });
    assert.match(report, /3 of 3 cases passed\./);
    assert.match(
      report,
      /The cases of a match \(F2\) ran as `play-final-answer` games, with their output attached; the others as `judge` commands in the browser terminal, with screenshots\./,
    );
    assert.match(report, /\| F2 \| a correct answer ends the match \| ✅ \|/);
  });

  test("the guess cases all ran as games, with their output attached", () => {
    const report = buildReport(passingInput);
    assert.match(
      report,
      /2 of 2 cases passed\. Each case ran as a `play-guess` or `play-match` game, with its output attached\. The outputs are in the \[Playwright HTML report\]/,
    );
    assert.match(report, /\| M1 \| a guess starts a sub turn \| ✅ \|/);
  });

  test("a section of stories counts the stories and the cases they show", () => {
    const report = buildReport(passingInput);
    assert.match(
      report,
      /### ✅ Game-session evidence \(client side\)\n1 of 1 stories passed, showing 2 cases\./,
    );
    assert.match(
      report,
      /### ✅ Turn evidence \(client side\)\n2 of 2 stories passed, showing 4 cases\./,
    );
  });

  test("a story row lists every case it shows", () => {
    const report = buildReport(passingInput);
    assert.match(
      report,
      /\| S1, S6 \| a session starts from the seed \| ✅ \|/,
    );
    assert.match(
      report,
      /\| C5, V5 \| the blocks and the time limits \| ✅ \|/,
    );
  });

  test("the turn section gathers its spec files, each case named by its file", () => {
    const report = buildReport(passingInput);
    assert.match(
      report,
      /\| turn T6, T8 \| the main turn waits for the responses \| ✅ \|/,
    );
    assert.match(
      report,
      /\| sequential-main-turn M4, S1 \| the turns go around \| ✅ \|/,
    );
  });

  test("each section ends with the cases a client cannot reach", () => {
    const report = buildReport({
      ...passingInput,
      evidence: {
        ...EVIDENCE,
        unreachable: { "final-answer": ["P1", "I7"], "sub-turn": ["G1"] },
      },
    });
    assert.match(
      report,
      /\| I3 \| an empty answer is invalid \| ✅ \|\n\nNot reachable from a client, so the engine tests cover them \(reasons in `review\/decisions\.md`\): P1, I7\./,
    );
    assert.match(
      report,
      /cover them \(reasons in `review\/decisions\.md`\): sub-turn G1\./,
    );
  });

  test("item-collection has its own section with P cases listed", () => {
    const report = buildReport(passingInput);
    assert.match(report, /### ✅ Item-collection evidence \(client side\)/);
    assert.match(
      report,
      /2 of 2 cases passed\. Each case ran as a `partition` command/,
    );
    assert.match(report, /\| P1 \| a Global Item Set of 1 item \| ✅ \|/);
  });

  test("lists the guessing-response cases by ID, without its other flows", () => {
    const report = buildReport(passingInput);
    assert.match(report, /\| T3 \| one match allows only that item \| ✅ \|/);
    assert.match(report, /\| I5 \| Skip when one item matches \| ✅ \|/);
    assert.ok(!report.includes("a valid response completes the round |"));
  });

  test("a repository without evidence gets only the generic tables", () => {
    const { evidence, ...withoutEvidence } = passingInput;
    assert.ok(evidence);
    const report = buildReport(withoutEvidence);
    assert.ok(!report.includes("evidence (client side)"));
    assert.ok(!report.includes("Playwright"));
    assert.match(
      report,
      /^<!-- ci-report -->\n\n## ✅ CI passed\n\n### Code quality/,
    );
  });

  test("a failing evidence case marks only its own module", () => {
    const failing = PLAYWRIGHT_JUNIT.replace(
      'time="0.5"></testcase>\n    <testcase name="guessing-response: scenario',
      'time="0.5"><failure message="x">x</failure></testcase>\n    <testcase name="guessing-response: scenario',
    );
    const report = buildReport({
      ...passingInput,
      suites: [
        { name: "End to end", cases: parseJUnit(failing), coverage: null },
      ],
    });
    assert.match(report, /### ✅ Final-answer evidence/);
    assert.match(report, /### ❌ Guessing-response evidence/);
    assert.match(report, /1 of 2 cases passed/);
  });

  test("a failing check or test turns the headline red and names the failures", () => {
    const report = buildReport({
      ...passingInput,
      checks: [{ name: "Lint", outcome: "failure" }],
      suites: [
        { name: "Engine unit", cases: parseJUnit(NODE_JUNIT), coverage: null },
      ],
    });
    assert.match(report, /## ❌ CI failed/);
    assert.match(report, /\| Lint \| ❌ failure \|/);
    assert.match(report, /- Engine unit: T2 fails/);
  });

  test("a suite with no results file is shown as missing, not as passing", () => {
    const report = buildReport({
      ...passingInput,
      suites: [{ name: "End to end", cases: null, coverage: null }],
    });
    assert.match(report, /\| End to end \| ⚠️ no results \|/);
    assert.match(report, /## ❌ CI failed/);
  });
});

describe("shared result readers", () => {
  test("eslintCounts adds up errors and warnings, and tallies the rules", () => {
    const json = JSON.stringify([
      { errorCount: 1, warningCount: 0, messages: [{ ruleId: "max-lines" }] },
      {
        errorCount: 1,
        warningCount: 1,
        messages: [{ ruleId: "max-lines" }, { ruleId: null }],
      },
    ]);
    assert.deepEqual(eslintCounts(json), {
      errors: 2,
      warnings: 1,
      byRule: { "max-lines": 2, "(no rule)": 1 },
    });
  });

  test("duplicationCounts reads the jscpd totals", () => {
    const json = JSON.stringify({
      statistics: { total: { clones: 2, percentage: 0.4 } },
    });
    assert.deepEqual(duplicationCounts(json), { clones: 2, percentage: 0.4 });
  });

  test("evidenceCases lists the cases of one module with their ID and status", () => {
    const cases: readonly TestCaseResult[] = [
      { name: "guessing-response: results › T3 one match", status: "passed" },
      {
        name: "guessing-response: invalid input › GI4 a case",
        status: "failed",
      },
      { name: "final-answer: results › T1 other module", status: "passed" },
      {
        name: "guessing-response: scenario › a valid response completes",
        status: "passed",
      },
    ];
    assert.deepEqual(evidenceCases(cases, "guessing-response"), [
      { id: "T3", title: "one match", kind: "results", status: "passed" },
      { id: "GI4", title: "a case", kind: "invalid input", status: "failed" },
    ]);
  });

  test("evidenceCases reads every ID a story test starts with", () => {
    const cases: readonly TestCaseResult[] = [
      { name: "game-session: play › S1 M1 V2 a guess", status: "passed" },
    ];
    assert.deepEqual(evidenceCases(cases, "game-session"), [
      { id: "S1, M1, V2", title: "a guess", kind: "play", status: "passed" },
    ]);
  });
});
