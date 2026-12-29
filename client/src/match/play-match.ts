// An interactive match: the client sits where --position says, or where the
// engine draws, and picks a guess or a Final Answer on each turn, and responds to the guesses of the bots. The engine's
// game session plays it, bots included; this file only asks and reports.
import {
  isInvalid,
  setSizesOf,
  validateGameSettings,
  validateSeed,
} from "mystery-game-engine";

import type {
  GameSettings,
  PlayerView,
  SessionView,
  SetSizes,
} from "mystery-game-engine";
import { itemsOf } from "../shared/game/read-items.ts";
import { matchGameOf } from "../shared/game/client-games.ts";
import { formatItems } from "../shared/view/formatting.ts";
import {
  askUntilRead,
  newTurnPrinter,
  playGame,
  printGlobalItemSet,
  reportWinner,
  startGame,
} from "../shared/game/session-game.ts";
import { text } from "../shared/view/texts.ts";
import { MOVE_INPUTS } from "./moves.ts";
import { openReport, reportTurn, shownToYou } from "./match-output.ts";
import type { CommandContext, Terminal } from "../program/commands.ts";
import type { CommandOptions } from "../shared/command-line/arguments.ts";
import type { GamePlay } from "../shared/game/session-game.ts";
import type { Timer } from "../shared/terminal/key-terminal.ts";

/**
 * @example
 * await playMatch({ global: 10, players: 4, "final-answer-set": 3,
 *   "player-set": 1, seed: 7 }, context);
 */
export async function playMatch(
  options: CommandOptions,
  context: CommandContext,
): Promise<void> {
  const { terminal, animation } = context;
  const settings = matchGameOf(options, animation.allowance(options.players));
  if (!(await introduce(settings, context))) {
    return;
  }
  const session = startGame(settings, context);
  if (session === null) {
    return;
  }
  const end = await playGame(session, context, matchPlay(context));
  if (end === null) {
    terminal.print(text("match.noMove"));
    return;
  }
  await reportWinner(end, context);
}

function matchPlay(context: CommandContext): GamePlay {
  const { terminal } = context;
  const printer = newTurnPrinter(
    context,
    ({ player }) => terminal.print(seatLine(player)),
    reportTurn,
  );
  return {
    askMove: (view, timer) => askForMove(view, terminal, timer),
    showView: printer.showView,
    showOpen: (view) => printer.showOpen(openReport(view)),
    remind: (view) => remind(view, terminal),
    invalidKey: "match.invalid",
  };
}

/**
 * The welcome, then the wait for Enter, before the game starts: the clock of
 * the first turn starts with it. Settings or a seed the engine refuses get
 * neither; startGame says why.
 *
 * @returns False when the user left instead of starting.
 */
async function introduce(
  settings: GameSettings,
  context: CommandContext,
): Promise<boolean> {
  const checks = [validateGameSettings(settings), validateSeed(context.seed)];
  if (checks.some(isInvalid)) {
    return true;
  }
  await typeWelcome(setSizesOf(settings), context);
  return readyToStart(context);
}

/**
 * Where a user reads, waits for Enter, so the welcome can be read; a pipe
 * never waits.
 *
 * @returns False on Ctrl+C or the end of input.
 */
async function readyToStart({
  terminal,
  animation,
}: CommandContext): Promise<boolean> {
  if (!animation.lists) {
    return true;
  }
  const reply = await terminal.ask(text("match.pressEnterToStart"));
  terminal.print("");
  return reply !== null;
}

/**
 * What the match is about. The Remaining Item Set is named only when it has items. Its size is what the
 * Player Sets and the Final Answer Set leave of the Global Item Set (D21): the
 * game is not dealt yet, so no item is known.
 */
function welcomeOf(sizes: SetSizes): string {
  const { globalSize, finalAnswerSetSize, playerCount, playerSetSize } = sizes;
  const remaining =
    globalSize - finalAnswerSetSize - playerCount * playerSetSize;
  const players = playerCount;
  return [
    text("match.welcomeMystery", {
      global: globalSize,
      finalAnswerSet: finalAnswerSetSize,
    }),
    remaining === 0
      ? text("match.welcomePlayers", { players })
      : text("match.welcomeRemaining", { players, remaining }),
    text("match.welcomeRisk"),
  ].join("\n");
}

/** Typed out with animation, then a blank line. */
async function typeWelcome(
  sizes: SetSizes,
  { terminal, animation }: CommandContext,
): Promise<void> {
  for (const line of welcomeOf(sizes).split("\n")) {
    await animation.typeLine(terminal, line);
  }
  terminal.print("");
}

function seatLine({ position, players }: PlayerView): string {
  return text("play.seat", { position, players: players.length });
}

/**
 * What the client would scroll back for, before each prompt: the sets, what
 * was shown to them, and the guess to respond to, if a bot guessed.
 */
function remind(view: SessionView, terminal: Terminal): void {
  const { player } = view;
  const shown = shownToYou(view);
  printGlobalItemSet(player, terminal);
  terminal.print(text("play.yourSet", { own: formatItems(player.playerSet) }));
  terminal.print(
    shown.length === 0
      ? text("match.shownNothing")
      : text("match.shownToYou", { shown: shown.join(", ") }),
  );
  printAsked(player.subTurn, terminal);
}

/** @param subTurn Null on the client's own turn. */
function printAsked(subTurn: PlayerView["subTurn"], terminal: Terminal): void {
  if (subTurn === null) {
    return;
  }
  const position = subTurn.mainAction.actorPosition;
  const items = formatItems(itemsOf(subTurn.mainMove));
  terminal.print(text("match.asked", { position, items }));
}

/**
 * A main action on the client's own turn; a response when a bot guessed.
 *
 * @returns Null when input ended.
 */
function askForMove(
  { player }: SessionView,
  terminal: Terminal,
  timer?: Timer,
): Promise<unknown> {
  const input = MOVE_INPUTS[player.subTurn === null ? "action" : "response"];
  return askUntilRead(terminal, input.prompt, input.hint, input.read, timer);
}
