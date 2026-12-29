// Gathers each kind of evidence from the repository's files. Every part reads
// only files, so the same files give the same evidence.
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { findBannedWords, rankFindings } from "./banned-words.ts";
import { compareNames } from "./drift.ts";
import { parseIndexExports } from "./engine-names.ts";
import { readSources } from "./files.ts";
import { buildMatrix } from "./matrix.ts";
import { parseSpecNames } from "./spec-names.ts";
import { parseVocabulary } from "./vocabulary.ts";
import type { RankedFinding } from "./banned-words.ts";
import type { Drift } from "./drift.ts";
import type { ModuleConfig, ModuleMatrix } from "./matrix.ts";
import type { OpenPoint } from "./vocabulary.ts";

const IDENTIFIER_SHAPED = /^[A-Za-z_]\w*$/;

/** Where the evidence is saved, relative to the repository root. */
export const EVIDENCE_FILE = "results/review-evidence.json";

/** The contents of review/modules.json. */
export type ReviewConfig = {
  readonly modules: readonly ModuleConfig[];
  readonly vocabulary: {
    readonly file: string;
    readonly scan: {
      readonly folders: readonly string[];
      readonly extensions: readonly string[];
    };
    readonly prototype: string;
  };
  readonly drift: {
    readonly index: string;
    readonly folders: readonly string[];
  };
};

/**
 * @param root The repository root.
 * @returns Reads a file relative to the root.
 */
export function textReader(root: string): (path: string) => string {
  return (path) => readFileSync(join(root, path), "utf8");
}

export function caseMatrix(
  root: string,
  config: ReviewConfig,
): readonly ModuleMatrix[] {
  return buildMatrix(config.modules, textReader(root));
}

export type VocabularyEvidence = {
  readonly termsChecked: number;
  readonly openPoints: readonly OpenPoint[];
  readonly bannedWords: readonly RankedFinding[];
};

/**
 * @returns The banned words found, and what the vocabulary already
 *   admits is open.
 */
export function vocabularyEvidence(
  root: string,
  { vocabulary: settings }: ReviewConfig,
): VocabularyEvidence {
  const vocabulary = parseVocabulary(textReader(root)(settings.file));
  const { folders, extensions } = settings.scan;
  const sources = readSources(root, folders, extensions);
  const prototypeSources = readSources(root, [settings.prototype], [".md"]);
  return {
    termsChecked: vocabulary.terms.length,
    openPoints: vocabulary.openPoints,
    bannedWords: rankFindings(
      findBannedWords(vocabulary, sources, prototypeSources),
    ),
  };
}

/** @returns Spec names against engine names. */
export function driftEvidence(root: string, config: ReviewConfig): Drift {
  const read = textReader(root);
  const vocabulary = parseVocabulary(read(config.vocabulary.file));
  const fromPseudocode = config.modules.flatMap(({ name, spec }) =>
    parseSpecNames(read(spec)).map((entry) => ({ ...entry, from: name })),
  );
  const fromVocabulary = vocabulary.terms
    .flatMap(({ pseudocode }) => pseudocode)
    .filter((name) => IDENTIFIER_SHAPED.test(name))
    .map((name) => ({ name, kind: "vocabulary", from: "vocabulary" }));
  return compareNames({
    specNames: [...fromPseudocode, ...fromVocabulary],
    indexExports: parseIndexExports(read(config.drift.index)),
    sources: readSources(root, config.drift.folders, [".ts"]),
    openPoints: vocabulary.openPoints.map(({ name }) => name),
  });
}
