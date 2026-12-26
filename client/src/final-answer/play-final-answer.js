// An interactive final answer game: the client is player 1, and the bots
// answer at once, at random, until somebody wins. The engine decides every
// outcome; this file only asks and reports.
import { FinalAnswerAction } from "mystery-game-engine";

import { finalAnswerGame, sizesOf } from "../shared/round/client-games.js";
import { formatItems } from "../shared/formatting.js";
import { readItems } from "../shared/round/read-items.js";
import {
  askUntilRead,
  newTurnPrinter,
  playRound,
  reportWinner,
  startRound,
} from "../shared/round/session-round.js";
import { text } from "../shared/texts.js";

/** @typedef {import("../commands.js").CommandContext} CommandContext */
/** @typedef {import("../commands.js").Terminal} Terminal */
/** @typedef {import("../shared/command-line/arguments.js").CommandOptions} CommandOptions */
/** @typedef {import("../shared/round/session-round.js").SessionView} SessionView */

/**
 * @example
 * await playFinalAnswerMatch({ global: 10, "final-answer-set": 3, players: 4,
 *   "player-set": 1 }, context);
 *
 * @param {CommandOptions} options
 * @param {CommandContext} context
 * @returns {Promise<void>}
 */
export async function playFinalAnswerMatch(options, context) {
  const { terminal } = context;
  const session = startRound(finalAnswerGame(sizesOf(options)), context);
  if (session === null) {
    return;
  }
  const end = await playRound(session, context, {
    askMove: () => askForAnswer(terminal),
    showView: newTurnPrinter(
      (view) => announceGame(view, terminal),
      (turn, view) => printAnswer(turn, view, terminal),
    ),
    invalidKey: "finalAnswer.invalid",
  });
  if (end === null) {
    terminal.print(text("finalAnswer.noAnswer"));
    return;
  }
  reportWinner(end, context);
}

/**
 * @param {Terminal} terminal
 * @returns {Promise<{ kind: object, move: number[] } | null>}
 */
async function askForAnswer(terminal) {
  const answer = await askUntilRead(
    terminal,
    "finalAnswer.prompt",
    "play.notNumbers",
    readItems,
  );
  return answer === null ? null : { kind: FinalAnswerAction, move: answer };
}

/**
 * @param {SessionView} view
 * @param {Terminal} terminal
 */
function announceGame({ player }, terminal) {
  const items = formatItems(player.globalItemSet);
  terminal.print(text("play.globalItemSet", { items }));
  terminal.print(
    text("finalAnswer.pick", {
      size: player.finalAnswerSetSize,
      players: player.players.length,
    }),
  );
}

/**
 * A Final Answer, and the status it gave its player: Winner or Eliminated,
 * which no later turn changes.
 *
 * @param {SessionView["player"]["playedTurns"][number]} turn
 * @param {SessionView} view
 * @param {Terminal} terminal
 */
function printAnswer({ position, move }, { player }, terminal) {
  const { status } = player.players[position - 1];
  terminal.print(
    text("finalAnswer.playerAnswers", {
      position,
      items: formatItems(move),
      status,
    }),
  );
}
