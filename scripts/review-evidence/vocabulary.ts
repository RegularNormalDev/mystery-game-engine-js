// Reads prototype/vocabulary.md: each term with the pseudocode names it owns
// and the words not to use for it, plus the naming points the vocabulary
// already admits are open, so a reviewer does not report them as new.
import { captured } from "../captured.ts";

export type VocabularyTerm = {
  readonly term: string;
  /** The heading the term's table is under. */
  readonly section: string;
  /** Names written in backticks. */
  readonly pseudocode: readonly string[];
  readonly doNotUse: readonly string[];
};

export type OpenPoint = { readonly name: string; readonly point: string };

const BACKTICKED = /`([^`]+)`/g;

/** @returns The trimmed cells of a table row. */
function cellsOf(line: string): readonly string[] {
  return line
    .split("|")
    .slice(1, -1)
    .map((cell) => cell.trim());
}

/** A table, with the heading it sits under. */
type Table = {
  readonly section: string;
  readonly header: readonly string[];
  readonly rows: readonly (readonly string[])[];
};

/** @returns Every table: it ends at the first line that is not a table row. */
function readTables(markdown: string): readonly Table[] {
  const tables: (Table & { readonly rows: (readonly string[])[] })[] = [];
  let section = "";
  let inTable = false;
  for (const line of markdown.split("\n")) {
    if (!line.startsWith("|")) {
      inTable = false;
      section = line.startsWith("#") ? line.replace(/^#+/, "").trim() : section;
    } else if (inTable) {
      tables.at(-1)?.rows.push(cellsOf(line));
    } else {
      tables.push({ section, header: cellsOf(line), rows: [] });
      inTable = true;
    }
  }
  // The first row after the header is the |---| separator.
  return tables.map((table) => ({ ...table, rows: table.rows.slice(1) }));
}

/** @returns The names in backticks. */
function backticked(cell: string): readonly string[] {
  return captured(cell, BACKTICKED);
}

/** @returns The comma separated words, without empty ones. */
function listOf(cell: string): readonly string[] {
  return cell
    .split(",")
    .map((word) => word.trim())
    .filter(Boolean);
}

/** @returns The term of a table row; a cell the row lacks counts as empty. */
function termOf(
  section: string,
  header: readonly string[],
  cells: readonly string[],
): VocabularyTerm {
  const cell = (column: string) => cells[header.indexOf(column)] ?? "";
  return {
    term: cell("Term"),
    section,
    pseudocode: backticked(cell("In pseudocode")),
    doNotUse: listOf(cell("Do not use")),
  };
}

/**
 * @example
 * parseVocabulary(markdown).terms[0].doNotUse; // ["deck"]
 *
 * @param markdown The text of prototype/vocabulary.md.
 */
export function parseVocabulary(markdown: string): {
  readonly terms: readonly VocabularyTerm[];
  readonly openPoints: readonly OpenPoint[];
} {
  const tables = readTables(markdown);
  const terms = tables
    .filter(({ header }) => header.includes("Do not use"))
    .flatMap(({ section, header, rows }) =>
      rows.map((cells) => termOf(section, header, cells)),
    );
  const openPoints = tables
    .filter(({ section }) => section === "Open naming points")
    .flatMap(({ rows }) =>
      rows.map(([name = "", point = ""]) => ({
        name: name.replaceAll("`", ""),
        point,
      })),
    );
  return { terms, openPoints };
}
