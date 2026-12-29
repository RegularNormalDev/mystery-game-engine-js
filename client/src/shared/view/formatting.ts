// Plain-text formatting shared by both flows.
import { text } from "./texts.ts";

/**
 * @example
 * formatItems([3, 8, 9]); // "3 8 9"
 */
export function formatItems(items: readonly number[]): string {
  return items.length === 0 ? "(none)" : items.join(" ");
}

/** What every report of a game has. The reason is null for a completed one. */
type StatusReport = {
  readonly status: string;
  readonly reason: string | null;
};

/**
 * The first lines of the report of a game: how it went, and why not.
 *
 * @example
 * formatStatus({ status: "Invalid", reason: "empty answer" });
 * // ["Status: Invalid", "Reason: empty answer"]
 */
export function formatStatus({
  status,
  reason,
}: StatusReport): readonly string[] {
  const line = text("result.status", { status });
  return reason === null ? [line] : [line, text("result.reason", { reason })];
}

export type Column = readonly [title: string, width: number];

/** One line for the titles, then one for each row. */
export function table(
  columns: readonly Column[],
  rows: readonly (readonly string[])[],
): readonly string[] {
  const header = columns.map(([title]) => title);
  return [header, ...rows].map((cells) =>
    cells
      .map((cell, index) => cell.padEnd(columns[index]?.[1] ?? 0))
      .join("")
      .trimEnd(),
  );
}
