// The case matrix: for each prototype module, which of its test cases an
// engine test names and which a client evidence test names. It only reads
// names. It does not run anything, and does not judge whether a test is good.
// This repository uses the engine side, and the client's repository its own.
import { parseSpecCases } from "./cases.ts";
import { findCaseReferences } from "./references.ts";

export type ModuleConfig = {
  readonly name: string;
  /** Path of the prototype module file. */
  readonly spec: string;
  /** Engine test files for this module. A client leaves them out. */
  readonly engineTests?: readonly string[];
  /**
   * Client files that show its cases; empty or left out when the module has no
   * client evidence.
   */
  readonly clientEvidence?: readonly string[];
  /** Case ID to the reason a client cannot reach it. */
  readonly clientUnreachable?: Record<string, string>;
};

export type ModuleMatrix = {
  readonly name: string;
  readonly total: number;
  readonly cases: readonly {
    readonly id: string;
    readonly section: string;
    readonly engine: readonly string[];
    readonly client: readonly string[];
  }[];
  /** Cases no engine test names. */
  readonly missingEngine: readonly string[];
  /**
   * Cases no client file names and that are not declared unreachable; null
   * when no client evidence is expected.
   */
  readonly missingClient: readonly string[] | null;
  readonly unreachable: Record<string, string>;
  /** IDs engine tests name that the prototype lacks. */
  readonly unknownEngineIds: readonly string[];
  /** Same, for the client files. */
  readonly unknownClientIds: readonly string[];
  /** IDs the prototype uses twice. */
  readonly duplicateIds: readonly string[];
};

/** @returns File path to the case IDs it names. */
function referencesByFile(
  files: readonly string[],
  readText: (path: string) => string,
): Map<string, Set<string>> {
  return new Map(
    files.map((file) => [file, findCaseReferences(readText(file))]),
  );
}

/** @returns The files that name the case. */
function filesNaming(
  byFile: Map<string, Set<string>>,
  id: string,
): readonly string[] {
  return [...byFile].filter(([, ids]) => ids.has(id)).map(([file]) => file);
}

/** @returns IDs named in the files that are not in `known`. */
function unknownIds(
  byFile: Map<string, Set<string>>,
  known: Set<string>,
): readonly string[] {
  const named = new Set([...byFile.values()].flatMap((ids) => [...ids]));
  return [...named].filter((id) => !known.has(id)).sort();
}

/** @returns The IDs that appear more than once. */
function repeated(ids: readonly string[]): readonly string[] {
  return [...new Set(ids.filter((id, index) => ids.indexOf(id) !== index))];
}

/**
 * @example
 * buildMatrix([{ name: "demo", spec: "s.md", engineTests: [], clientEvidence: [] }], read)[0].total; // 4
 *
 * @param readText Throws when a file is missing.
 */
export function buildMatrix(
  modules: readonly ModuleConfig[],
  readText: (path: string) => string,
): readonly ModuleMatrix[] {
  return modules.map((module) => moduleMatrix(module, readText));
}

function moduleMatrix(
  module: ModuleConfig,
  readText: (path: string) => string,
): ModuleMatrix {
  const { name, spec, engineTests = [], clientEvidence = [] } = module;
  const unreachable = module.clientUnreachable ?? {};
  const specCases = parseSpecCases(readText(spec));
  const engine = referencesByFile(engineTests, readText);
  const client = referencesByFile(clientEvidence, readText);
  const cases = specCases.map(({ id, section }) => ({
    id,
    section,
    engine: filesNaming(engine, id),
    client: filesNaming(client, id),
  }));
  const known = new Set(specCases.map(({ id }) => id));
  return {
    name,
    total: cases.length,
    cases,
    missingEngine: cases
      .filter(({ engine: f }) => f.length === 0)
      .map(({ id }) => id),
    missingClient:
      clientEvidence.length === 0
        ? null
        : cases
            .filter(
              ({ id, client: f }) => f.length === 0 && !(id in unreachable),
            )
            .map(({ id }) => id),
    unreachable,
    unknownEngineIds: unknownIds(engine, known),
    unknownClientIds: unknownIds(client, known),
    duplicateIds: repeated(specCases.map(({ id }) => id)),
  };
}
