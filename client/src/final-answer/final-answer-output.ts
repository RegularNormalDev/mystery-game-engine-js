// Plain-text formatting of the reports of final answer games for the terminal.
import { PlayerStatus } from "mystery-game-engine";

import { formatStatus, table } from "../shared/view/formatting.ts";
import type { GameReport } from "mystery-game-engine";
import type { Column } from "../shared/view/formatting.ts";
import { text } from "../shared/view/texts.ts";

/** What is printed of the engine's report of one game. */
export type FinalAnswerReport = Pick<
  GameReport,
  "sizes" | "status" | "reason" | "players"
>;

const CLIENT_POSITION = 1;

const SCALE_COLUMNS: readonly Column[] = [
  [text("columns.global"), 8],
  [text("columns.finalAnswerSet"), 18],
  [text("columns.players"), 9],
  [text("columns.status"), 11],
  [text("columns.client"), 12],
  [text("columns.winner"), 8],
  [text("columns.reason"), 0],
];

/**
 * The lines of the report of one game.
 *
 * @example
 * formatScenarioReport({ status: "Invalid", reason: "at least 2 players are needed" });
 * // ["Status: Invalid", "Reason: at least 2 players are needed"]
 */
export function formatScenarioReport(
  report: FinalAnswerReport,
): readonly string[] {
  if (report.players === null) {
    return formatStatus(report);
  }
  return [
    ...formatStatus(report),
    text("finalAnswer.client", { clientStatus: clientStatusIn(report) }),
    text("finalAnswer.winner", { position: winnerIn(report) }),
  ];
}

/**
 * A table with one row per game of a scale run.
 *
 * @example
 * formatScaleReport(reports); // a header line, then one line per game
 *
 * @returns A header line, then one line per row.
 */
export function formatScaleReport(
  reports: readonly FinalAnswerReport[],
): readonly string[] {
  return table(SCALE_COLUMNS, reports.map(scaleCells));
}

function scaleCells(report: FinalAnswerReport): readonly string[] {
  const { sizes } = report;
  return [
    String(sizes.globalSize),
    String(sizes.finalAnswerSetSize),
    String(sizes.playerCount),
    report.status,
    clientStatusIn(report) ?? "-",
    String(winnerIn(report) ?? "-"),
    report.reason ?? "",
  ];
}

/** @returns Null when the game could not be played. */
function clientStatusIn({ players }: FinalAnswerReport): string | null {
  return players?.[CLIENT_POSITION - 1]?.status ?? null;
}

function winnerIn({ players }: FinalAnswerReport): number | null {
  const winner = players?.find(({ status }) => status === PlayerStatus.Winner);
  return winner?.position ?? null;
}
