// Builds the Markdown report posted on every pull request.
import { caseCount, evidenceCases, summarize } from "./results.ts";
import type {
  DuplicationCounts,
  EslintCounts,
  EvidenceCase,
  TestCaseResult,
  TestStatus,
} from "./results.ts";

export type SuiteResult = {
  readonly name: string;
  /** Null when the results file is missing. */
  readonly cases: readonly TestCaseResult[] | null;
  /** Line coverage percentage. */
  readonly coverage: number | null;
};

export type ReportInput = {
  /** Step outcomes from Actions. */
  readonly checks: readonly {
    readonly name: string;
    readonly outcome: string;
  }[];
  readonly suites: readonly SuiteResult[];
  readonly eslint: Omit<EslintCounts, "byRule"> | null;
  readonly duplication: DuplicationCounts | null;
  /** Where the HTML report with screenshots is. */
  readonly runUrl: string;
  /** The cases no client can reach, by spec, from `review/modules.json`. */
  readonly unreachable?: Record<string, readonly string[]>;
};

/** A section of the report. */
type EvidenceModule = {
  /** The spec files whose cases the section shows. */
  readonly specs: readonly string[];
  readonly title: string;
  /** The command each case runs in the browser terminal. */
  readonly command?: string;
  /**
   * The group whose cases are games of the CLI, with their output attached
   * instead of a screenshot.
   */
  readonly games?: { readonly kind: string; readonly command: string };
  /** How every case ran, when none is one command in the browser terminal. */
  readonly ranAs?: string;
  /**
   * True when every test is a story, which shows several cases: the section
   * then counts both.
   */
  readonly stories?: boolean;
};

// Lets the workflow find its own comment and edit it instead of adding one.
export const REPORT_MARKER = "<!-- ci-report -->";
// The modules with client evidence get a section each, ahead of the generic
// tables: the actions first, Final Answer at the top, then the other modules.
// Their Playwright cases are named "<spec>: <kind> › T1 <title>", such as
// "final-answer: game results › T1 a correct answer is Correct". A story, one
// game that shows several cases, starts with all their IDs. A section can
// gather several spec files whose IDs repeat, as Turn does: each case is then
// named by its file.
const GAMES = "with the output attached. The outputs";
const MODULES: readonly EvidenceModule[] = [
  {
    specs: ["final-answer"],
    title: "Final-answer evidence (client side)",
    command: "judge",
    // The cases of a match are whole games of the CLI, not one command.
    games: { kind: "match", command: "play-final-answer" },
  },
  {
    specs: ["guessing-response"],
    title: "Guessing-response evidence (client side)",
    command: "respond",
  },
  {
    specs: ["guess"],
    title: "Guess evidence (client side)",
    // The engine has no command for one guess, so every case is a game.
    ranAs:
      "Each case ran as a `play-guess` or `play-match` game, with its output attached. The outputs",
  },
  {
    specs: ["item-collection"],
    title: "Item-collection evidence (client side)",
    command: "partition",
  },
  {
    specs: ["game-settings"],
    stories: true,
    title: "Game-settings evidence (client side)",
    ranAs: `Each story ran \`settings\` commands or games of the CLI, ${GAMES}`,
  },
  {
    specs: ["game-session"],
    stories: true,
    title: "Game-session evidence (client side)",
    ranAs: `Each story ran games of the CLI, ${GAMES}`,
  },
  {
    specs: ["match"],
    stories: true,
    title: "Match evidence (client side)",
    ranAs: `Each story ran games of the CLI, ${GAMES}`,
  },
  {
    specs: ["turn", "main-turn", "sequential-main-turn", "sub-turn"],
    stories: true,
    title: "Turn evidence (client side)",
    ranAs: `Each story ran games of the CLI, ${GAMES}`,
  },
];
const DECISIONS = "`review/decisions.md`";

/**
 * @example
 * buildReport({ checks: [], suites: [], eslint: null, duplication: null, runUrl: "" });
 */
export function buildReport(input: ReportInput): string {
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

function headline({ checks, suites }: ReportInput): string {
  const checksPassed = checks.every(({ outcome }) => outcome === "success");
  const suitesPassed = suites.every(
    ({ cases }) => cases !== null && summarize(cases).failed === 0,
  );
  return checksPassed && suitesPassed ? "## ✅ CI passed" : "## ❌ CI failed";
}

function checksSection({ checks, eslint, duplication }: ReportInput): string {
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

function suitesSection(suites: readonly SuiteResult[]): string {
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

/** How the cases ran: one sentence, or two ways when some cases are games. */
function howCasesRan(
  { command, games, ranAs }: EvidenceModule,
  found: readonly { readonly id: string; readonly kind: string }[],
): string {
  if (ranAs !== undefined) {
    return ranAs;
  }
  const played = found.filter(({ kind }) => kind === games?.kind);
  if (played.length === 0) {
    return `Each case ran as a \`${command}\` command in the browser terminal. Screenshots`;
  }
  const ids = played.map(({ id }) => id).join(", ");
  return `The cases of a ${games?.kind} (${ids}) ran as \`${games?.command}\` games, with their output attached; the others as \`${command}\` commands in the browser terminal, with screenshots. Both`;
}

/**
 * The cases of every spec of the section, named by their file when the
 * section has more than one.
 */
function sectionCases(
  specs: readonly string[],
  suites: readonly SuiteResult[],
): readonly EvidenceCase[] {
  const all = suites.flatMap(({ cases }) => cases ?? []);
  return specs.flatMap((spec) =>
    evidenceCases(all, spec).map((found) => ({
      ...found,
      id: caseName(specs, spec, found.id),
    })),
  );
}

function caseName(specs: readonly string[], spec: string, id: string): string {
  return specs.length > 1 ? `${spec} ${id}` : id;
}

/** @returns Empty when a client reaches every case. */
function unreachableLine(
  specs: readonly string[],
  unreachable: Record<string, readonly string[]>,
): string {
  const ids = specs.flatMap((spec) =>
    (unreachable[spec] ?? []).map((id) => caseName(specs, spec, id)),
  );
  return ids.length === 0
    ? ""
    : `Not reachable from a client, so the engine tests cover them (reasons in ${DECISIONS}): ${ids.join(", ")}.`;
}

/** @returns How many tests passed: stories, with the cases they show. */
function passedLine(
  { stories }: EvidenceModule,
  found: readonly { readonly id: string }[],
  passed: number,
): string {
  return stories
    ? `${passed} of ${found.length} stories passed, showing ${caseCount(found)} cases.`
    : `${passed} of ${found.length} cases passed.`;
}

/** @returns Empty when no case of the module ran. */
function evidenceSection(
  module: EvidenceModule,
  { suites, runUrl, unreachable = {} }: ReportInput,
): string {
  const { specs, title } = module;
  const found = sectionCases(specs, suites);
  if (found.length === 0) {
    return "";
  }
  const passed = found.filter(({ status }) => status === "passed").length;
  const icon = passed === found.length ? "✅" : "❌";
  const rows = found.map(
    ({ id, title: caseTitle, status }) =>
      `| ${id} | ${caseTitle} | ${statusIcon(status)} |`,
  );
  const intro = `${passedLine(module, found, passed)} ${howCasesRan(module, found)} are in the [Playwright HTML report](${runUrl}) artifact.`;
  const table = ["| Case | Test | Result |", "|---|---|---|", ...rows];
  const notReached = unreachableLine(specs, unreachable);
  return [`### ${icon} ${title}`, intro, "", ...table]
    .concat(notReached === "" ? [] : ["", notReached])
    .join("\n");
}

/** @returns Empty when nothing failed. */
function failuresSection(suites: readonly SuiteResult[]): string {
  const failures = suites.flatMap(({ name, cases }) =>
    (cases ?? [])
      .filter(({ status }) => status === "failed")
      .map((test) => `- ${name}: ${test.name}`),
  );
  return failures.length === 0
    ? ""
    : ["### Failed tests", ...failures].join("\n");
}

/** @param outcome A step outcome: success, failure, cancelled, skipped. */
function outcomeCell(outcome: string): string {
  return outcome === "success" ? "✅" : "❌ " + outcome;
}

function statusIcon(status: TestStatus): string {
  return { passed: "✅", failed: "❌", skipped: "⏭️" }[status];
}
