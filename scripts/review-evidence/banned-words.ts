// Finds the words the vocabulary says not to use. It reports where they
// appear and how much weight to give each hit; it does not decide. A word can
// be banned for one term and still be part of another vocabulary name (deal is
// banned for Partition, yet dealPlayerSets is a name), and the prototype may
// use it too, so the reviewer judges each one.
import { containsPhrase, splitWords } from "./words.ts";
import type { VocabularyTerm } from "./vocabulary.ts";

const SNIPPET_LENGTH = 160;

export type SourceFile = { readonly path: string; readonly text: string };

export type Hit = {
  readonly path: string;
  readonly line: number;
  readonly text: string;
};

export type BannedWordFinding = {
  /** The term the word is banned for. */
  readonly term: string;
  readonly phrase: string;
  /**
   * True when a vocabulary term or name contains the phrase, so a hit may be
   * correct use of the other term.
   */
  readonly contested: boolean;
  /** Lines of the prototype that use the phrase. */
  readonly prototypeUses: number;
  readonly hits: readonly Hit[];
};

/** A line of a source, with its words. */
type IndexedLine = Hit & { readonly words: readonly string[] };

function indexLines(sources: readonly SourceFile[]): readonly IndexedLine[] {
  return sources.flatMap(({ path, text }) =>
    text.split("\n").map((content, index) => ({
      path,
      line: index + 1,
      text: content.trim().slice(0, SNIPPET_LENGTH),
      words: splitWords(content),
    })),
  );
}

/** @returns Every term and pseudocode name, as words. */
function vocabularyNames(
  terms: readonly VocabularyTerm[],
): readonly (readonly string[])[] {
  return terms.flatMap(({ term, pseudocode }) =>
    [term, ...pseudocode].map(splitWords),
  );
}

/**
 * @example
 * findBannedWords(parseVocabulary(text), [{ path: "a.ts", text: "const deck;" }], [])[0].phrase; // "deck"
 *
 * @param sources The code and texts to check.
 * @param prototypeSources The prototype, to see whether it uses
 *   the word itself.
 * @returns Only the banned words that a source uses.
 */
export function findBannedWords(
  vocabulary: { readonly terms: readonly VocabularyTerm[] },
  sources: readonly SourceFile[],
  prototypeSources: readonly SourceFile[],
): readonly BannedWordFinding[] {
  const lines = indexLines(sources);
  const prototypeLines = indexLines(prototypeSources);
  const names = vocabularyNames(vocabulary.terms);
  return vocabulary.terms
    .flatMap(({ term, doNotUse }) =>
      doNotUse.map((phrase) => ({ term, phrase })),
    )
    .map(({ term, phrase }) => {
      const words = splitWords(phrase);
      const uses = (list: readonly IndexedLine[]) =>
        list.filter((line) => containsPhrase(line.words, words));
      return {
        term,
        phrase,
        contested: names.some((name) => containsPhrase(name, words)),
        prototypeUses: uses(prototypeLines).length,
        hits: uses(lines).map(({ path, line, text }) => ({ path, line, text })),
      };
    })
    .filter(({ hits }) => hits.length > 0);
}

/**
 * Contested: part of another vocabulary name, so most hits are correct.
 * Introduced: the code uses the word and the prototype never does. Shared:
 * the prototype uses it too.
 */
export type Signal = "introduced" | "shared" | "contested";

export type RankedFinding = BannedWordFinding & {
  readonly signal: Signal;
  readonly hitCount: number;
};

const SIGNAL_ORDER: readonly Signal[] = ["introduced", "shared", "contested"];

function signalOf({ contested, prototypeUses }: BannedWordFinding): Signal {
  if (contested) {
    return "contested";
  }
  return prototypeUses === 0 ? "introduced" : "shared";
}

/**
 * @example
 * rankFindings(findings)[0].signal; // "introduced"
 *
 * @returns Most telling first. A contested finding keeps only its count: the hits
 *   are mostly correct use of the other term, and a reviewer can search for
 *   them. Other findings keep every hit.
 */
export function rankFindings(
  findings: readonly BannedWordFinding[],
): readonly RankedFinding[] {
  return findings
    .map((finding) => {
      const signal = signalOf(finding);
      const hits = signal === "contested" ? [] : finding.hits;
      return { ...finding, signal, hitCount: finding.hits.length, hits };
    })
    .sort(
      (a, b) =>
        SIGNAL_ORDER.indexOf(a.signal) - SIGNAL_ORDER.indexOf(b.signal) ||
        b.hitCount - a.hitCount,
    );
}
