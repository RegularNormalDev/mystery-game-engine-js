// Spec drift: the names the prototype defines against the names the engine
// has. It compares names only; whether a function behaves as written is the
// reviewer's job and the case matrix's.
import { findDeclarations, identifiersIn } from "./engine-names.ts";
import type { SourceFile } from "./banned-words.ts";

export type NamedBySpec = {
  readonly name: string;
  readonly kind: string;
  readonly from: string;
};

export type NameStatus = "exported" | "declared" | "mentioned" | "absent";

/** A name of the spec, with every kind and source that gave it. */
type SpecEntry = {
  readonly name: string;
  readonly kinds: readonly string[];
  readonly from: readonly string[];
};

/** What compareNames reads. */
export type DriftInput = {
  /** Names from the pseudocode and the vocabulary. */
  readonly specNames: readonly NamedBySpec[];
  /** The package's public API. */
  readonly indexExports: readonly string[];
  /** The engine's code. */
  readonly sources: readonly SourceFile[];
  /** Names the vocabulary already lists as open. */
  readonly openPoints: readonly string[];
};

export type Drift = {
  readonly names: readonly (SpecEntry & {
    readonly status: NameStatus;
    readonly openPoint: boolean;
  })[];
  readonly publicNotInSpec: readonly {
    readonly name: string;
    readonly openPoint: boolean;
  }[];
  readonly attention: readonly {
    readonly name: string;
    readonly reason: string;
  }[];
};

function mergeNames(specNames: readonly NamedBySpec[]): readonly SpecEntry[] {
  const merged = new Map<string, SpecEntry>();
  for (const { name, kind, from } of specNames) {
    const entry = merged.get(name) ?? { name, kinds: [], from: [] };
    merged.set(name, {
      name,
      kinds: [...new Set([...entry.kinds, kind])],
      from: [...new Set([...entry.from, from])],
    });
  }
  return [...merged.values()];
}

/** @returns Why the name needs a reviewer's attention, or null. */
function attentionReason(
  { kinds }: SpecEntry,
  status: NameStatus,
): string | null {
  if (status === "absent") {
    return "absent from the engine";
  }
  const isFunction = kinds.includes("function");
  return isFunction && status === "mentioned"
    ? "a function the engine never declares"
    : null;
}

/**
 * @example
 * compareNames({ specNames, indexExports: ["a"], sources, openPoints: [] }).attention; // []
 */
export function compareNames({
  specNames,
  indexExports,
  sources,
  openPoints,
}: DriftInput): Drift {
  const exported = new Set(indexExports);
  const declared = new Set(
    sources.flatMap(({ text }) => [...findDeclarations(text)]),
  );
  const mentioned = new Set(
    sources.flatMap(({ text }) => [...identifiersIn(text)]),
  );
  const open = new Set(openPoints);
  const known: readonly (readonly [Set<string>, NameStatus])[] = [
    [exported, "exported"],
    [declared, "declared"],
    [mentioned, "mentioned"],
  ];
  const statusOf = (name: string): NameStatus =>
    known.find(([set]) => set.has(name))?.[1] ?? "absent";
  const names = mergeNames(specNames).map((entry) => ({
    ...entry,
    status: statusOf(entry.name),
    openPoint: open.has(entry.name),
  }));
  const inSpec = new Set(names.map(({ name }) => name));
  return {
    names,
    publicNotInSpec: indexExports
      .filter((name) => !inSpec.has(name))
      .map((name) => ({ name, openPoint: open.has(name) })),
    attention: names.flatMap((entry) => {
      const reason = attentionReason(entry, entry.status);
      return reason === null ? [] : [{ name: entry.name, reason }];
    }),
  };
}
