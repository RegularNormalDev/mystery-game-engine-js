// An interactive final answer game: the client sits where --position says,
// or where the engine draws, and the bots answer at once, at random, until
// somebody wins. The engine decides every outcome; this file only asks and
// reports.
import { FinalAnswerAction, PlayerStatus } from "mystery-game-engine";

import { finalAnswerGameOf } from "../shared/round/client-games.js";
import { formatItems } from "../shared/view/formatting.js";
import { readItems } from "../shared/round/read-items.js";
import {
  askUntilRead,
  newTurnPrinter,
  outOfTimeLine,
  playRound,
  printGlobalItemSet,
  reportWinner,
  startRound,
} from "../shared/round/session-round.js";
import { verdictStep } from "../shared/round/turn-report.js";
import { text } from "../shared/view/texts.js";

/** @typedef {import("../program/commands.js").CommandContext} CommandContext */
/** @typedef {import("../program/commands.js").Terminal} Terminal */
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
  const allowance = context.animation.allowance(options.players);
  const session = startRound(finalAnswerGameOf(options, allowance), context);
  if (session === null) {
    return;
  }
  const end = await playRound(session, context, finalAnswerPlay(context));
  if (end === null) {
    terminal.print(text("finalAnswer.noAnswer"));
    return;
  }
  await reportWinner(end, context);
}

/**
 * @param {CommandContext} context
 * @returns {import("../shared/round/session-round.js").RoundPlay}
 */
function finalAnswerPlay(context) {
  const { terminal } = context;
  return {
    askMove: (_view, timer) => askForAnswer(terminal, timer),
    showView: newTurnPrinter(
      context,
      (view) => announceGame(view, terminal),
      reportAnswer,
    ).showView,
    remind: ({ player }) => printGlobalItemSet(player, terminal),
    invalidKey: "finalAnswer.invalid",
  };
}

/**
 * @param {Terminal} terminal
 * @param {import("../shared/terminal/key-terminal.js").Timer} [timer]
 * @returns {Promise<unknown>} The move; null when input ended, TIME_UP
 *   when the countdown ran out.
 */
async function askForAnswer(terminal, timer) {
  const answer = await askUntilRead(
    terminal,
    "finalAnswer.prompt",
    "play.notNumbers",
    readItems,
    timer,
  );
  return Array.isArray(answer)
    ? { kind: FinalAnswerAction, move: answer }
    : answer;
}

/**
 * @param {SessionView} view
 * @param {Terminal} terminal
 */
function announceGame({ player }, terminal) {
  terminal.print(
    text("finalAnswer.pick", {
      size: player.finalAnswerSetSize,
      position: player.position,
      players: player.players.length,
    }),
  );
}

/**
 * A Final Answer, and the status it gave its player: Winner or Eliminated,
 * which no later turn changes. With animation, the status is the verdict
 * revealed after the answer.
 *
 * @param {SessionView["player"]["playedTurns"][number]} turn
 * @param {SessionView} view
 * @returns {import("../shared/round/turn-report.js").TurnReport}
 */
function reportAnswer(turn, { player }) {
  const lost = outOfTimeLine(turn);
  if (lost !== null) {
    return { line: lost, head: null, steps: [] };
  }
  const { position, move } = turn;
  const { status } = player.players[position - 1];
  const items = formatItems(move);
  const won = status === PlayerStatus.Winner;
  return {
    line: text("finalAnswer.playerAnswers", { position, items, status }),
    head: text("play.answerHead", { position, items }),
    deciding:
      position === player.position ? null : text("play.deciding", { position }),
    steps: [verdictStep(won, status)],
  };
}
