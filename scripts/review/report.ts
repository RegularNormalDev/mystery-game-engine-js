// The format of the reviewer's report, and whether a saved report can still be
// trusted. The runner, not the reviewer, writes the stamp that ties a report
// to the code it looked at.

/** The headings every report has, in this order. */
export const REQUIRED_SECTIONS = [
  "## Verdict",
  "## Findings",
  "## Questions for the human",
  "## Gaps between prototype and delivery",
  "## Not checked",
];

/** A report: what it says, and what its stamp ties it to. */
export type ParsedReport = {
  /** Null without a stamp. */
  readonly fingerprint: string | null;
  readonly reviewer: string | null;
  /** Null also for an old stamp. */
  readonly model: string | null;
  readonly verdict: string;
  readonly openQuestions: number;
};

/** What the runner writes on a report. */
export type Stamp = {
  readonly fingerprint: string;
  readonly reviewer: string;
  readonly model?: string | undefined;
};

export type ReportStatus = {
  readonly state: "missing" | "stale" | "invalid" | "fresh";
  /** True only for a fresh report that approves with no open question. */
  readonly ready: boolean;
  readonly problems: readonly string[];
} & Partial<Omit<ParsedReport, "fingerprint">>;

const VERDICTS = ["changes needed", "undecided", "approve"];
const STAMP =
  /<!-- review: fingerprint=([0-9a-f]+) reviewer=(\S+)(?: model=(\S+))? -->/;
const LIST_ITEM = /^(?:- |\d+\. )(.*)$/;

/**
 * @returns The lines under the heading, up to the next
 *   "## " heading; null when the heading is missing.
 */
function sectionLines(text: string, heading: string): readonly string[] | null {
  const lines = text.split("\n");
  const start = lines.findIndex((line) => line.trim() === heading);
  if (start === -1) {
    return null;
  }
  const rest = lines.slice(start + 1);
  const end = rest.findIndex((line) => line.startsWith("## "));
  return end === -1 ? rest : rest.slice(0, end);
}

/** @returns The list items that are real questions, not "None". */
function countQuestions(lines: readonly string[]): number {
  return lines
    .map((line) => line.trim().match(LIST_ITEM)?.[1])
    .filter((item) => item !== undefined)
    .filter((item) => item.trim().replace(/\.$/, "").toLowerCase() !== "none")
    .length;
}

/**
 * @param lines The Verdict section.
 * @returns One of the verdicts, or "unknown".
 */
function verdictOf(lines: readonly string[] | null): string {
  const first =
    (lines ?? []).map((line) => line.trim().toLowerCase()).find(Boolean) ?? "";
  return VERDICTS.find((verdict) => first.startsWith(verdict)) ?? "unknown";
}

/**
 * @example
 * parseReport(text).verdict; // "undecided"
 *
 * @param text A report.
 */
export function parseReport(text: string): ParsedReport {
  const stamp = text.match(STAMP);
  return {
    fingerprint: stamp?.[1] ?? null,
    reviewer: stamp?.[2] ?? null,
    model: stamp?.[3] ?? null,
    verdict: verdictOf(sectionLines(text, "## Verdict")),
    openQuestions: countQuestions(
      sectionLines(text, "## Questions for the human") ?? [],
    ),
  };
}

/**
 * @example
 * validateReport(text); // { valid: true, problems: [] }
 *
 * @param text A report.
 * @returns Whether it has every
 *   section and a verdict that agrees with its questions.
 */
export function validateReport(text: string): {
  readonly valid: boolean;
  readonly problems: readonly string[];
} {
  const problems = REQUIRED_SECTIONS.filter(
    (heading) => sectionLines(text, heading) === null,
  ).map((heading) => `missing section: ${heading}`);
  const { verdict, openQuestions } = parseReport(text);
  if (problems.length === 0 && verdict === "unknown") {
    problems.push("the verdict is not approve, changes needed or undecided");
  }
  if (verdict === "approve" && openQuestions > 0) {
    const open =
      openQuestions === 1 ? "1 question is" : `${openQuestions} questions are`;
    problems.push(`the verdict approves while ${open} open`);
  }
  return { valid: problems.length === 0, problems };
}

/**
 * @param text A report.
 * @returns The report with a first line that ties it to the code.
 */
export function stampReport(
  text: string,
  { fingerprint, reviewer, model }: Stamp,
): string {
  const name = reviewer.replace(/\s+/g, "-");
  const modelPart = model ? ` model=${model.replace(/\s+/g, "-")}` : "";
  return `<!-- review: fingerprint=${fingerprint} reviewer=${name}${modelPart} -->\n\n${text}`;
}

/**
 * @example
 * reportStatus(null, "ab12cd").state; // "missing"
 *
 * @param text The saved report, or null when there is none.
 * @param currentFingerprint The fingerprint of the code now.
 */
export function reportStatus(
  text: string | null,
  currentFingerprint: string,
): ReportStatus {
  if (text === null) {
    return { state: "missing", ready: false, problems: [] };
  }
  const parsed = parseReport(text);
  if (parsed.fingerprint !== currentFingerprint) {
    return { state: "stale", ready: false, problems: [] };
  }
  const { valid, problems } = validateReport(text);
  const { verdict, openQuestions, reviewer, model } = parsed;
  return {
    state: valid ? "fresh" : "invalid",
    ready: valid && verdict === "approve" && openQuestions === 0,
    problems,
    verdict,
    openQuestions,
    reviewer,
    model,
  };
}

/** @returns " by reviewer (model)", or "" when no reviewer is known. */
function reviewerLabel(
  reviewer: ReportStatus["reviewer"],
  model: ReportStatus["model"],
): string {
  if (!reviewer) {
    return "";
  }
  const modelPart = model ? ` (${model})` : "";
  return ` by ${reviewer}${modelPart}`;
}

/**
 * @example
 * describeStatus({ state: "missing", ready: false, problems: [] }); // "review: missing. Run npm run review."
 *
 * @returns One line a person can act on.
 */
export function describeStatus({
  state,
  ready,
  problems,
  verdict,
  openQuestions,
  reviewer,
  model,
}: ReportStatus): string {
  const lines = {
    missing: "review: missing. Run npm run review.",
    stale: "review: stale, the code changed after it. Run npm run review.",
    invalid: `review: invalid (${problems.join("; ")}). Run npm run review.`,
  };
  if (state !== "fresh") {
    return lines[state];
  }
  const questions = `${openQuestions} open question${openQuestions === 1 ? "" : "s"}`;
  const who = reviewerLabel(reviewer, model);
  return `review: fresh${who}, verdict ${verdict}, ${questions}${ready ? ". Ready." : ". Not ready."}`;
}

/**
 * @example
 * extractReport("Thinking…\n## Verdict\nApprove"); // "## Verdict\nApprove"
 *
 * @param output Everything the reviewer printed.
 * @returns The text from the Verdict heading on, so a preamble such as
 *   "I'll start by reading the evidence" is not part of the report. Unchanged
 *   when there is no such heading.
 */
export function extractReport(output: string): string {
  const lines = output.split("\n");
  const start = lines.findIndex((line) => line.trim() === REQUIRED_SECTIONS[0]);
  return start === -1 ? output : lines.slice(start).join("\n");
}
