// An interactive guessing response: a bot guesses at random as player 1, and
// the client is player 2, the first to respond. It is the engine's tutorial
// of the guessing response: one main turn, and every set is shown at the
// end. The engine judges every response and says what the client may see.
import { guessingResponseGame, sizesOf } from "../shared/game/client-games.ts";
import { formatItems } from "../shared/view/formatting.ts";
import {
  announceOwnSet,
  reportGuessGameEnd,
  showGuessGame,
} from "../shared/game/guess-game.ts";
import { itemsOf, readResponse } from "../shared/game/read-items.ts";
import {
  askUntilRead,
  playGame,
  startGame,
} from "../shared/game/session-game.ts";
import type { GamePlay } from "../shared/game/session-game.ts";
import { text } from "../shared/view/texts.ts";
import type { CommandContext, Terminal } from "../program/commands.ts";
import type { CommandOptions } from "../shared/command-line/arguments.ts";
import type { SessionView } from "mystery-game-engine";

/**
 * @example
 * await playGuessingResponse({ global: 10, players: 4, "final-answer-set": 3,
 *   "player-set": 1 }, context);
 */
export async function playGuessingResponse(
  options: CommandOptions,
  context: CommandContext,
): Promise<void> {
  const { terminal } = context;
  const settings = guessingResponseGame(sizesOf(options));
  const session = startGame(settings, context);
  if (session === null) {
    return;
  }
  const end = await playGame(session, context, gamePlay(context));
  if (end === null) {
    terminal.print(text("guessingResponse.noResponse"));
    return;
  }
  await reportGuessGameEnd(end, context);
}

function gamePlay(context: CommandContext): GamePlay {
  const { terminal } = context;
  return {
    askMove: () => askForResponse(terminal),
    showView: (view) =>
      showGuessGame(view, context, () => announceGuess(view, terminal)),
    invalidKey: "guessingResponse.invalid",
  };
}

/** The client's own set, and the guess of the bot they respond to. */
function announceGuess(view: SessionView, terminal: Terminal): void {
  announceOwnSet(view, terminal);
  const guess = itemsOf(view.player.subTurn?.mainMove);
  terminal.print(text("result.guess", { items: formatItems(guess) }));
}

/** @returns Null when input ended. */
function askForResponse(terminal: Terminal): Promise<unknown> {
  return askUntilRead(
    terminal,
    "guessingResponse.prompt",
    "guessingResponse.notAnItem",
    readResponse,
  );
}
