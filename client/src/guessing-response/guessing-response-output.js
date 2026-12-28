// Plain-text formatting of the reports of guessing response rounds.
import { formatSets, formatShown } from "../shared/game/guess-game.js";
import {
  formatItems,
  formatGameReport,
  table,
} from "../shared/view/formatting.js";
import { text } from "../shared/view/texts.js";

/**
 * What the engine's runScale returns for one game: its only played turn is
 * the guess of the bot, with its full outcome.
 *
 * @typedef {object} GuessingResponseReport
 * @property {{ globalSize: number, finalAnswerSetSize: number, playerCount: number, playerSetSize: number }} sizes
 * @property {"Completed" | "Invalid"} status
 * @property {string | null} reason
 * @property {import("../shared/game/guess-game.js").GameSets | null} partition
 * @property {{ move: number[], outcome: { shownBy: number | null, shownItem: number | null } }[] | null} playedTurns
 */

const GUESSING_RESPONSE_COLUMNS = [
  [text("columns.global"), 8],
  [text("columns.finalAnswerSet"), 18],
  [text("columns.players"), 9],
  [text("columns.playerSet"), 12],
  [text("columns.status"), 11],
  [text("columns.shownBy"), 10],
  [text("columns.item"), 6],
  [text("columns.reason"), 0],
];

/**
 * The lines of the report of one game.
 *
 * @example
 * formatGuessingScenarioReport({ status: "Invalid", reason: "guess must not be empty" });
 *
 * @param {GuessingResponseReport} report
 * @returns {string[]}
 */
export function formatGuessingScenarioReport(report) {
  return formatGameReport(report, () => {
    const [{ move, outcome }] = report.playedTurns;
    return [
      ...formatSets(report.partition),
      text("result.guess", { items: formatItems(move) }),
      formatShown(outcome.shownBy, outcome.shownItem),
    ];
  });
}

/**
 * A table with one row per game of a scale run.
 *
 * @example
 * formatGuessingResponseReport(reports);
 *
 * @param {GuessingResponseReport[]} reports
 * @returns {string[]} A header line, then one line per row.
 */
export function formatGuessingResponseReport(reports) {
  const rows = reports.map(reportCells);
  return table(GUESSING_RESPONSE_COLUMNS, rows);
}

/**
 * @param {GuessingResponseReport} report
 * @returns {string[]}
 */
function reportCells({ sizes, status, reason, playedTurns }) {
  const { shownBy, shownItem } = playedTurns?.[0].outcome ?? {};
  return [
    String(sizes.globalSize),
    String(sizes.finalAnswerSetSize),
    String(sizes.playerCount),
    String(sizes.playerSetSize),
    status,
    String(shownBy ?? "-"),
    String(shownItem ?? "-"),
    reason ?? "",
  ];
}
