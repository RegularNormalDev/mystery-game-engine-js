// Reads what the checks wrote: lint and duplication counts, unit and
// end-to-end results. It reads files only; running the checks is the
// caller's job.
import {
  caseCount,
  duplicationCounts,
  eslintCounts,
  evidenceCases,
  lineCoverage,
  parseJUnit,
  summarize,
} from "../ci-report/results.ts";
import type {
  DuplicationCounts,
  EslintCounts,
  TestCaseResult,
  TestCounts,
} from "../ci-report/results.ts";

/** The counts of a unit suite, or that it left no results file. */
export type UnitSuite =
  | { readonly name: string; readonly missing: true }
  | (TestCounts & {
      readonly name: string;
      readonly missing?: never;
      readonly coverage: number | null;
      readonly failedCases: readonly string[];
    });

/** The evidence tests of a module, and the prototype cases they show. */
export type ModuleEvidence = {
  readonly module: string;
  readonly tests: number;
  readonly passed: number;
  /** A story test shows several. */
  readonly cases: number;
  readonly failedCases: readonly string[];
};

/** What the checks reported; null where a check left no file. */
export type Reports = {
  readonly eslint: EslintCounts | null;
  readonly duplication: DuplicationCounts | null;
  readonly unit: readonly UnitSuite[];
  readonly e2e:
    | (TestCounts & {
        readonly failedCases: readonly string[];
        readonly modules: readonly ModuleEvidence[];
      })
    | null;
};

/** Name, JUnit file and LCOV file. */
type SuiteFiles = readonly [
  name: string,
  junitFile: string,
  lcovFile: string | null,
];

const UNIT_SUITES: readonly SuiteFiles[] = [
  ["engine", "engine/results/engine.xml", "engine/results/engine.lcov"],
  ["client", "client/results/client.xml", "client/results/client.lcov"],
  ["scripts", "results/scripts.xml", null],
];

/** @returns The names of the failed tests. */
function failedNames(cases: readonly TestCaseResult[]): readonly string[] {
  return cases
    .filter(({ status }) => status === "failed")
    .map(({ name }) => name);
}

function unitSuite(
  read: (path: string) => string | null,
  [name, junitFile, lcovFile]: SuiteFiles,
): UnitSuite {
  const junit = read(junitFile);
  if (junit === null) {
    return { name, missing: true };
  }
  const cases = parseJUnit(junit);
  const lcov = lcovFile === null ? null : read(lcovFile);
  return {
    name,
    ...summarize(cases),
    coverage: lcov === null ? null : lineCoverage(lcov),
    failedCases: failedNames(cases),
  };
}

/** @returns One entry per module that has evidence cases. */
function moduleEvidence(
  cases: readonly TestCaseResult[],
  modules: readonly string[],
): readonly ModuleEvidence[] {
  return modules
    .map((module) => ({ module, found: evidenceCases(cases, module) }))
    .filter(({ found }) => found.length > 0)
    .map(({ module, found }) => ({
      module,
      tests: found.length,
      passed: found.filter(({ status }) => status === "passed").length,
      cases: caseCount(found),
      failedCases: found
        .filter(({ status }) => status === "failed")
        .map(({ id }) => id),
    }));
}

/**
 * @example
 * reportsEvidence(read, ["final-answer"]).e2e?.modules[0]?.module; // "final-answer"
 *
 * @param read Reads a file relative to the
 *   repository root; null when it does not exist.
 * @param modules Modules whose client evidence to count.
 */
export function reportsEvidence(
  read: (path: string) => string | null,
  modules: readonly string[],
): Reports {
  const eslint = read("results/eslint.json");
  const duplication = read("results/jscpd-report.json");
  const e2e = read("client/results/e2e.xml");
  const e2eCases = e2e === null ? null : parseJUnit(e2e);
  return {
    eslint: eslint === null ? null : eslintCounts(eslint),
    duplication: duplication === null ? null : duplicationCounts(duplication),
    unit: UNIT_SUITES.map((suite) => unitSuite(read, suite)),
    e2e:
      e2eCases === null
        ? null
        : {
            ...summarize(e2eCases),
            failedCases: failedNames(e2eCases),
            modules: moduleEvidence(e2eCases, modules),
          },
  };
}
