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
  /** Left out when the repository shows no evidence. */
  readonly evidence?: Evidence;
};

/** What a client shows of the prototype's cases. */
export type Evidence = {
  /** In the order of the report, ahead of the generic tables. */
  readonly sections: readonly EvidenceSection[];
  /** The cases no client can reach, by spec. */
  readonly unreachable: Record<string, readonly string[]>;
  /** The file that says why, for the reader of the report. */
  readonly reasonsIn: string;
};

/**
 * A section of the report. Its Playwright cases are named "<spec>: <kind> › T1
 * <title>", such as "final-answer: game results › T1 a correct answer is
 * Correct". A story, one game that shows several cases, starts with all their
 * IDs.
 */
export type EvidenceSection = {
  /**
   * The spec files whose cases the section shows. Their IDs can repeat, so
   * with more than one, each case is named by its file.
   */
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
/**
 * @example
 * buildReport({ checks: [], suites: [], eslint: null, duplication: null, runUrl: "" });
 */
export function buildReport(input: ReportInput): string {
  const sections = input.evidence?.sections ?? [];
  // Only the evidence has screenshots and game outputs to look at.
  const run = input.evidence
    ? "Workflow run and Playwright HTML report"
    : "Workflow run";
  return [
    REPORT_MARKER,
    headline(input),
    ...sections.map((section) => evidenceSection(section, input)),
    checksSection(input),
    suitesSection(input.suites),
    failuresSection(input.suites),
    `[${run}](${input.runUrl})`,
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
  { command, games, ranAs }: EvidenceSection,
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
  evidence: Evidence | undefined,
): string {
  const ids = specs.flatMap((spec) =>
    (evidence?.unreachable[spec] ?? []).map((id) => caseName(specs, spec, id)),
  );
  return ids.length === 0
    ? ""
    : `Not reachable from a client, so the engine tests cover them (reasons in \`${evidence?.reasonsIn}\`): ${ids.join(", ")}.`;
}

/** @returns How many tests passed: stories, with the cases they show. */
function passedLine(
  { stories }: EvidenceSection,
  found: readonly { readonly id: string }[],
  passed: number,
): string {
  return stories
    ? `${passed} of ${found.length} stories passed, showing ${caseCount(found)} cases.`
    : `${passed} of ${found.length} cases passed.`;
}

/** @returns Empty when no case of the section ran. */
function evidenceSection(
  section: EvidenceSection,
  { suites, runUrl, evidence }: ReportInput,
): string {
  const { specs, title } = section;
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
  const intro = `${passedLine(section, found, passed)} ${howCasesRan(section, found)} are in the [Playwright HTML report](${runUrl}) artifact.`;
  const table = ["| Case | Test | Result |", "|---|---|---|", ...rows];
  const notReached = unreachableLine(specs, evidence);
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
