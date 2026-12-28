// An interactive match: the client sits where --position says, or where the
// engine draws, and picks a guess or a Final Answer on each turn, and responds to the guesses of the bots. The engine's
// game session plays it, bots included; this file only asks and reports.
import {
  isInvalid,
  setSizesOf,
  validateGameSettings,
  validateSeed,
} from "mystery-game-engine";

import { matchGameOf } from "../shared/game/client-games.js";
import { formatItems } from "../shared/view/formatting.js";
import {
  askUntilRead,
  newTurnPrinter,
  playGame,
  printGlobalItemSet,
  reportWinner,
  startGame,
} from "../shared/game/session-game.js";
import { text } from "../shared/view/texts.js";
import { MOVE_INPUTS } from "./moves.js";
import { openReport, reportTurn, shownToYou } from "./match-output.js";

/** @typedef {import("../program/commands.js").CommandContext} CommandContext */
/** @typedef {import("../program/commands.js").Terminal} Terminal */
/** @typedef {import("../shared/command-line/arguments.js").CommandOptions} CommandOptions */
/** @typedef {import("../shared/game/session-game.js").SessionView} SessionView */

/**
 * @example
 * await playMatch({ global: 10, players: 4, "final-answer-set": 3,
 *   "player-set": 1, seed: 7 }, context);
 *
 * @param {CommandOptions} options
 * @param {CommandContext} context
 * @returns {Promise<void>}
 */
export async function playMatch(options, context) {
  const { terminal } = context;
  const allowance = context.animation.allowance(options.players);
  const settings = matchGameOf(options, allowance);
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

/**
 * @param {CommandContext} context
 * @returns {import("../shared/game/session-game.js").GamePlay}
 */
function matchPlay(context) {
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
 * @param {object} settings
 * @param {CommandContext} context
 * @returns {Promise<boolean>} False when the user left instead of starting.
 */
async function introduce(settings, context) {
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
 * @param {CommandContext} context
 * @returns {Promise<boolean>} False on Ctrl+C or the end of input.
 */
async function readyToStart({ terminal, animation }) {
  if (!animation.lists) {
    return true;
  }
  const reply = await terminal.ask(text("match.pressEnterToStart"));
  terminal.print("");
  return reply !== null;
}

/**
 * What the match is about, typed out with animation, then a blank line. The
 * Remaining Item Set is named only when it has items. Its size is what the
 * Player Sets and the Final Answer Set leave of the Global Item Set (D21): the
 * game is not dealt yet, so no item is known.
 *
 * @param {{ globalSize: number, finalAnswerSetSize: number, playerCount: number, playerSetSize: number }} sizes
 *   The engine's, for valid settings.
 * @param {CommandContext} context
 */
async function typeWelcome(sizes, { terminal, animation }) {
  const { globalSize, finalAnswerSetSize, playerCount, playerSetSize } = sizes;
  const remaining =
    globalSize - finalAnswerSetSize - playerCount * playerSetSize;
  const players = playerCount;
  const welcome = [
    text("match.welcomeMystery", {
      global: globalSize,
      finalAnswerSet: finalAnswerSetSize,
    }),
    remaining === 0
      ? text("match.welcomePlayers", { players })
      : text("match.welcomeRemaining", { players, remaining }),
    text("match.welcomeRisk"),
  ];
  for (const line of welcome.join("\n").split("\n")) {
    await animation.typeLine(terminal, line);
  }
  terminal.print("");
}

/**
 * @param {SessionView["player"]} player
 * @returns {string}
 */
function seatLine({ position, players }) {
  return text("play.seat", { position, players: players.length });
}

/**
 * What the client would scroll back for, before each prompt: the sets, what
 * was shown to them, and the guess to respond to, if a bot guessed.
 *
 * @param {SessionView} view
 * @param {Terminal} terminal
 */
function remind(view, terminal) {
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

/**
 * @param {SessionView["player"]["subTurn"]} subTurn Null on the client's own turn.
 * @param {Terminal} terminal
 */
function printAsked(subTurn, terminal) {
  if (subTurn === null) {
    return;
  }
  const position = subTurn.mainAction.actorPosition;
  const items = formatItems(subTurn.mainMove);
  terminal.print(text("match.asked", { position, items }));
}

/**
 * A main action on the client's own turn; a response when a bot guessed.
 *
 * @param {SessionView} view
 * @param {Terminal} terminal
 * @param {import("../shared/terminal/key-terminal.js").Timer} [timer]
 * @returns {Promise<unknown | null>} Null when input ended.
 */
function askForMove({ player }, terminal, timer) {
  const input = MOVE_INPUTS[player.subTurn === null ? "action" : "response"];
  return askUntilRead(terminal, input.prompt, input.hint, input.read, timer);
}
