// Reads test results written by node:test (JUnit, LCOV) and Playwright (JUnit).
import { captured } from "../captured.ts";

export type TestStatus = "passed" | "failed" | "skipped";

export type TestCaseResult = {
  readonly name: string;
  readonly status: TestStatus;
};

export type TestCounts = {
  readonly passed: number;
  readonly failed: number;
  readonly skipped: number;
};

/** A test that shows prototype cases. */
export type EvidenceCase = {
  /** The IDs of a story are joined by commas. */
  readonly id: string;
  readonly title: string;
  readonly kind: string;
  readonly status: TestStatus;
};

export type EslintCounts = {
  readonly errors: number;
  readonly warnings: number;
  /** How many messages each rule gave. */
  readonly byRule: Readonly<Record<string, number>>;
};

export type DuplicationCounts = {
  readonly clones: number;
  readonly percentage: number;
};

/** One file of ESLint's `--format json` output. */
type LintedFile = {
  readonly errorCount: number;
  readonly warningCount: number;
  readonly messages?: readonly { readonly ruleId: string | null }[];
};

const TEST_CASE = /<testcase\b([^>]*?)(?:\/>|>([\s\S]*?)<\/testcase>)/g;
const XML_ENTITIES: Readonly<Record<string, string>> = {
  "&quot;": '"',
  "&apos;": "'",
  "&lt;": "<",
  "&gt;": ">",
  "&amp;": "&",
};

/**
 * @example
 * parseJUnit('<testcase name="T1"/>'); // [{ name: "T1", status: "passed" }]
 *
 * @param xml A JUnit XML document.
 * @returns One entry per testcase, in document order.
 */
export function parseJUnit(xml: string): readonly TestCaseResult[] {
  return [...xml.matchAll(TEST_CASE)].map(([, attributes = "", body = ""]) => ({
    name: decodeXml(attributes.match(/\bname="([^"]*)"/)?.[1] ?? ""),
    status: caseStatus(body),
  }));
}

/**
 * @example
 * summarize([{ name: "T1", status: "passed" }]); // { passed: 1, failed: 0, skipped: 0 }
 */
export function summarize(cases: readonly TestCaseResult[]): TestCounts {
  const counts = { passed: 0, failed: 0, skipped: 0 };
  for (const { status } of cases) {
    counts[status] += 1;
  }
  return counts;
}

/**
 * The share of instrumented lines that ran, over every file of an LCOV report.
 *
 * @example
 * lineCoverage("LF:4\nLH:3\n"); // 75
 *
 * @returns A percentage with one decimal, or null with no lines.
 */
export function lineCoverage(lcov: string): number | null {
  const total = (tag: string) =>
    captured(lcov, new RegExp(`^${tag}:(\\d+)$`, "gm")).reduce(
      (sum, count) => sum + Number(count),
      0,
    );
  const found = total("LF");
  return found === 0 ? null : Math.round((total("LH") / found) * 1000) / 10;
}

/** @param body The content between <testcase> and </testcase>. */
function caseStatus(body: string): TestStatus {
  if (/<(failure|error)\b/.test(body)) {
    return "failed";
  }
  return /<skipped\b/.test(body) ? "skipped" : "passed";
}

function decodeXml(text: string): string {
  return text.replace(
    /&(quot|apos|lt|gt|amp);/g,
    (entity) => XML_ENTITIES[entity] ?? entity,
  );
}

/**
 * @example
 * eslintCounts('[{"errorCount":1,"warningCount":0,"messages":[]}]').errors; // 1
 *
 * @param json ESLint's `--format json` output.
 */
export function eslintCounts(json: string): EslintCounts {
  const files: readonly LintedFile[] = JSON.parse(json);
  const total = (key: "errorCount" | "warningCount") =>
    files.reduce((sum, file) => sum + file[key], 0);
  const byRule: Record<string, number> = {};
  for (const { ruleId } of files.flatMap((file) => file.messages ?? [])) {
    const name = ruleId ?? "(no rule)";
    byRule[name] = (byRule[name] ?? 0) + 1;
  }
  return {
    errors: total("errorCount"),
    warnings: total("warningCount"),
    byRule,
  };
}

/**
 * @example
 * duplicationCounts('{"statistics":{"total":{"clones":0,"percentage":0}}}').clones; // 0
 *
 * @param json jscpd's JSON report.
 */
export function duplicationCounts(json: string): DuplicationCounts {
  const { clones, percentage } = JSON.parse(json).statistics.total;
  return { clones, percentage };
}

const CASE_ID = /^[A-Z]{1,2}\d+$/;

/**
 * How many prototype cases some evidence tests show: a story names several.
 *
 * @example
 * caseCount([{ id: "S1, M1" }, { id: "T2" }]); // 3
 *
 * @param found What evidenceCases returned.
 */
export function caseCount(found: readonly { readonly id: string }[]): number {
  return found.reduce((sum, { id }) => sum + id.split(", ").length, 0);
}

/**
 * Playwright names a module's evidence tests "<module>: <kind> › T1 <title>".
 * A story test, one game that shows several cases, starts with all their IDs:
 * "<module>: <kind> › S1 M1 V2 <title>".
 *
 * @example
 * evidenceCases([{ name: "final-answer: results › T1 a win", status: "passed" }], "final-answer"); // [{ id: "T1", title: "a win", kind: "results", status: "passed" }]
 *
 * @param module The module's prefix, such as guessing-response.
 * @returns The module's evidence cases, in order, with the kind of their group. The
 *   id of a story lists its IDs, joined by commas. Other tests of the same
 *   file are not included.
 */
export function evidenceCases(
  cases: readonly TestCaseResult[],
  module: string,
): readonly EvidenceCase[] {
  const prefix = `${module}: `;
  return cases
    .filter(({ name }) => name.startsWith(prefix))
    .map(({ name, status }) => {
      const parts = name.slice(prefix.length).split(" › ");
      const words = (parts.at(-1) ?? "").split(" ");
      const count = words.findIndex((word) => !CASE_ID.test(word));
      const ids = words.slice(0, count === -1 ? words.length : count);
      return {
        id: ids.join(", "),
        title: words.slice(ids.length).join(" "),
        kind: parts[0] ?? "",
        status,
      };
    })
    .filter(({ id }) => id !== "");
}
