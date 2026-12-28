// Builds the Markdown report posted on every pull request.
import { evidenceCases, summarize } from "./results.js";

/** @typedef {import("./results.js").TestCaseResult} TestCaseResult */
/**
 * @typedef {object} SuiteResult
 * @property {string} name
 * @property {TestCaseResult[] | null} cases Null when the results file is missing.
 * @property {number | null} coverage Line coverage percentage.
 */
/**
 * @typedef {object} ReportInput
 * @property {{ name: string, outcome: string }[]} checks Step outcomes from Actions.
 * @property {SuiteResult[]} suites
 * @property {{ errors: number, warnings: number } | null} eslint
 * @property {{ clones: number, percentage: number } | null} duplication
 * @property {string} runUrl Where the HTML report with screenshots is.
 */

// Lets the workflow find its own comment and edit it instead of adding one.
export const REPORT_MARKER = "<!-- ci-report -->";
// The modules with client evidence get a section each, ahead of the generic
// tables: the actions first, Final Answer at the top, then the other modules.
// Their Playwright cases are named "<prefix>: <kind> › T1 <title>",
// such as "final-answer: game results › T1 a correct answer is Correct".
const MODULES = [
  {
    prefix: "final-answer",
    title: "Final-answer evidence (client side)",
    command: "judge",
    // The cases of a match are whole games of the CLI, not one command.
    games: { kind: "match", command: "play-final-answer" },
  },
  {
    prefix: "guessing-response",
    title: "Guessing-response evidence (client side)",
    command: "respond",
  },
  {
    prefix: "guess",
    title: "Guess evidence (client side)",
    command: "play-guess",
    // The engine has no command for one guess, so every case is a game.
    allGames: ["play-guess", "play-match"],
  },
  {
    prefix: "item-collection",
    title: "Item-collection evidence (client side)",
    command: "partition",
  },
];

/**
 * @example
 * buildReport({ checks: [], suites: [], eslint: null, duplication: null, runUrl: "" });
 *
 * @param {ReportInput} input
 * @returns {string}
 */
export function buildReport(input) {
  return [
    REPORT_MARKER,
    headline(input),
    ...MODULES.map((module) => evidenceSection(module, input)),
    checksSection(input),
    suitesSection(input.suites),
    failuresSection(input.suites),
    `[Workflow run and Playwright HTML report](${input.runUrl})`,
  ]
    .filter(Boolean)
    .join("\n\n");
}

/**
 * @param {ReportInput} input
 * @returns {string}
 */
function headline({ checks, suites }) {
  const checksPassed = checks.every(({ outcome }) => outcome === "success");
  const suitesPassed = suites.every(
    ({ cases }) => cases !== null && summarize(cases).failed === 0,
  );
  return checksPassed && suitesPassed ? "## ✅ CI passed" : "## ❌ CI failed";
}

/**
 * @param {ReportInput} input
 * @returns {string}
 */
function checksSection({ checks, eslint, duplication }) {
  const rows = checks.map(
    ({ name, outcome }) => `| ${name} | ${outcomeCell(outcome)} |`,
  );
  const details = [
    eslint && `ESLint: ${eslint.errors} errors, ${eslint.warnings} warnings`,
    duplication &&
      `jscpd: ${duplication.clones} clones (${duplication.percentage}%)`,
  ].filter(Boolean);
  return [
    "### Code quality",
    "| Check | Result |",
    "|---|---|",
    ...rows,
    "",
    details.join(" · "),
  ].join("\n");
}

/**
 * @param {SuiteResult[]} suites
 * @returns {string}
 */
function suitesSection(suites) {
  const rows = suites.map(({ name, cases, coverage }) => {
    if (cases === null) {
      return `| ${name} | ⚠️ no results | - | - | - | - |`;
    }
    const { passed, failed, skipped } = summarize(cases);
    const coverageCell = coverage === null ? "-" : `${coverage}%`;
    return `| ${name} | ${failed === 0 ? "✅" : "❌"} | ${passed} | ${failed} | ${skipped} | ${coverageCell} |`;
  });
  const header =
    "| Suite | Result | Passed | Failed | Skipped | Line coverage |\n|---|---|---|---|---|---|";
  return ["### Tests", header, ...rows].join("\n");
}

/**
 * @typedef {object} EvidenceModule
 * @property {string} prefix
 * @property {string} title
 * @property {string} command The command each case runs in the browser terminal.
 * @property {{ kind: string, command: string }} [games] The group whose cases
 *   are games of the CLI, with their output attached instead of a screenshot.
 * @property {string[]} [allGames] The commands whose games ran every case,
 *   when no case is one command.
 */

/**
 * How the cases ran: one sentence, or two ways when some cases are games.
 *
 * @param {EvidenceModule} module
 * @param {{ id: string, kind: string }[]} found
 * @returns {string}
 */
function howCasesRan({ command, games, allGames }, found) {
  if (allGames !== undefined) {
    const commands = allGames.map((name) => `\`${name}\``).join(" or ");
    return `Each case ran as a ${commands} game, with its output attached. The outputs`;
  }
  const played = found.filter(({ kind }) => kind === games?.kind);
  if (played.length === 0) {
    return `Each case ran as a \`${command}\` command in the browser terminal. Screenshots`;
  }
  const ids = played.map(({ id }) => id).join(", ");
  return `The cases of a ${games?.kind} (${ids}) ran as \`${games?.command}\` games, with their output attached; the others as \`${command}\` commands in the browser terminal, with screenshots. Both`;
}

/**
 * @param {EvidenceModule} module
 * @param {ReportInput} input
 * @returns {string} Empty when no case of the module ran.
 */
function evidenceSection(module, { suites, runUrl }) {
  const { prefix, title } = module;
  const found = evidenceCases(
    suites.flatMap(({ cases }) => cases ?? []),
    prefix,
  );
  if (found.length === 0) {
    return "";
  }
  const passed = found.filter(({ status }) => status === "passed").length;
  const icon = passed === found.length ? "✅" : "❌";
  const rows = found.map(
    ({ id, title: caseTitle, status }) =>
      `| ${id} | ${caseTitle} | ${statusIcon(status)} |`,
  );
  const intro = `${passed} of ${found.length} cases passed. ${howCasesRan(module, found)} are in the [Playwright HTML report](${runUrl}) artifact.`;
  return [
    `### ${icon} ${title}`,
    intro,
    "",
    "| Case | Test | Result |",
    "|---|---|---|",
    ...rows,
  ].join("\n");
}

/**
 * @param {SuiteResult[]} suites
 * @returns {string} Empty when nothing failed.
 */
function failuresSection(suites) {
  const failures = suites.flatMap(({ name, cases }) =>
    (cases ?? [])
      .filter(({ status }) => status === "failed")
      .map((test) => `- ${name}: ${test.name}`),
  );
  return failures.length === 0
    ? ""
    : ["### Failed tests", ...failures].join("\n");
}

/**
 * @param {string} outcome A step outcome: success, failure, cancelled, skipped.
 * @returns {string}
 */
function outcomeCell(outcome) {
  return outcome === "success" ? "✅" : "❌ " + outcome;
}

/**
 * @param {import("./results.js").TestStatus} status
 * @returns {string}
 */
function statusIcon(status) {
  return { passed: "✅", failed: "❌", skipped: "⏭️" }[status];
}
