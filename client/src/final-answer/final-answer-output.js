// Plain-text formatting of the reports of final answer games for the terminal.
import { PlayerStatus } from "mystery-game-engine";

import { formatGameReport, table } from "../shared/view/formatting.js";
import { text } from "../shared/view/texts.js";

/**
 * What the engine's runScale returns for one game.
 *
 * @typedef {object} GameReport
 * @property {{ globalSize: number, finalAnswerSetSize: number, playerCount: number }} sizes
 * @property {"Completed" | "Invalid"} status
 * @property {string | null} reason
 * @property {{ position: number, status: string }[] | null} players
 */

const CLIENT_POSITION = 1;

const SCALE_COLUMNS = [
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
 *
 * @param {GameReport} report
 * @returns {string[]}
 */
export function formatScenarioReport(report) {
  return formatGameReport(report, () => [
    text("finalAnswer.client", { clientStatus: clientStatusIn(report) }),
    text("finalAnswer.winner", { position: winnerIn(report) }),
  ]);
}

/**
 * A table with one row per game of a scale run.
 *
 * @example
 * formatScaleReport(reports); // a header line, then one line per game
 *
 * @param {GameReport[]} reports
 * @returns {string[]} A header line, then one line per row.
 */
export function formatScaleReport(reports) {
  return table(SCALE_COLUMNS, reports.map(scaleCells));
}

/**
 * @param {GameReport} report
 * @returns {string[]}
 */
function scaleCells(report) {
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

/**
 * @param {GameReport} report
 * @returns {string | null} Null when the game could not be played.
 */
function clientStatusIn({ players }) {
  return players?.[CLIENT_POSITION - 1].status ?? null;
}

/**
 * @param {GameReport} report
 * @returns {number | null}
 */
function winnerIn({ players }) {
  const winner = players?.find(({ status }) => status === PlayerStatus.Winner);
  return winner?.position ?? null;
}
