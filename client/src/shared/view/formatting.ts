// Plain-text formatting shared by both flows.
import { text } from "./texts.ts";

/**
 * @example
 * formatItems([3, 8, 9]); // "3 8 9"
 */
export function formatItems(items: readonly number[]): string {
  return items.length === 0 ? "(none)" : items.join(" ");
}

/** What every report of a game has. */
export type StatusReport = {
  readonly status: string;
  readonly reason: string | null;
};

/**
 * The lines of a game report: its status, then the reason when it is
 * invalid, or the lines of a completed one.
 *
 * @example
 * formatGameReport({ status: "Invalid", reason: "empty answer" }, () => []);
 * // ["Status: Invalid", "Reason: empty answer"]
 *
 * @param completedLines Asked for only when the report has no reason.
 */
export function formatGameReport(
  report: StatusReport,
  completedLines: () => readonly string[],
): readonly string[] {
  const status = text("result.status", { status: report.status });
  if (report.reason !== null) {
    return [status, text("result.reason", { reason: report.reason })];
  }
  return [status, ...completedLines()];
}

/** @param columns Title and width. */
export function table(
  columns: readonly (readonly [title: string, width: number])[],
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
