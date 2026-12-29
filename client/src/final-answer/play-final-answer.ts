// An interactive final answer game: the client sits where --position says,
// or where the engine draws, and the bots answer at once, at random, until
// somebody wins. The engine decides every outcome; this file only asks and
// reports.
import { FinalAnswerAction, PlayerStatus } from "mystery-game-engine";
import type { PlayedTurn, SessionView } from "mystery-game-engine";

import { finalAnswerGameOf } from "../shared/game/client-games.ts";
import { formatItems } from "../shared/view/formatting.ts";
import { itemsOf, mainMoveReader } from "../shared/game/read-items.ts";
import {
  askUntilRead,
  newTurnPrinter,
  outOfTimeLine,
  playGame,
  printGlobalItemSet,
  reportWinner,
  startGame,
} from "../shared/game/session-game.ts";
import { entryAt } from "../shared/entry-at.ts";
import { verdictStep } from "../shared/game/turn-report.ts";
import { text } from "../shared/view/texts.ts";
import type { CommandContext, Terminal } from "../program/commands.ts";
import type { CommandOptions } from "../shared/command-line/arguments.ts";
import type { GamePlay } from "../shared/game/session-game.ts";
import type { TurnReport } from "../shared/game/turn-report.ts";
import type { Timer } from "../shared/terminal/key-terminal.ts";

/**
 * @example
 * await playFinalAnswerMatch({ global: 10, "final-answer-set": 3, players: 4,
 *   "player-set": 1 }, context);
 */
export async function playFinalAnswerMatch(
  options: CommandOptions,
  context: CommandContext,
): Promise<void> {
  const { terminal } = context;
  const allowance = context.animation.allowance(options.players);
  const session = startGame(finalAnswerGameOf(options, allowance), context);
  if (session === null) {
    return;
  }
  const end = await playGame(session, context, finalAnswerPlay(context));
  if (end === null) {
    terminal.print(text("finalAnswer.noAnswer"));
    return;
  }
  await reportWinner(end, context);
}

function finalAnswerPlay(context: CommandContext): GamePlay {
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

/** Null when input ended, TIME_UP when the countdown ran out. */
function askForAnswer(terminal: Terminal, timer?: Timer): Promise<unknown> {
  return askUntilRead(
    terminal,
    "finalAnswer.prompt",
    "play.notNumbers",
    mainMoveReader(FinalAnswerAction),
    timer,
  );
}

function announceGame({ player }: SessionView, terminal: Terminal): void {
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
 */
function reportAnswer(
  { action, position, move }: PlayedTurn,
  { player }: SessionView,
): TurnReport {
  if (action === null) {
    return { line: outOfTimeLine(position), head: null, steps: [] };
  }
  const { status } = entryAt(player.players, position - 1);
  const items = formatItems(itemsOf(move));
  const won = status === PlayerStatus.Winner;
  return {
    line: text("finalAnswer.playerAnswers", { position, items, status }),
    head: text("play.answerHead", { position, items }),
    deciding:
      position === player.position ? null : text("play.deciding", { position }),
    steps: [verdictStep(won, status)],
  };
}
