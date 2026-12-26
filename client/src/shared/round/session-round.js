// Plays one game of the engine for the client: it starts the session, asks
// for the client's moves and sends them. The bots act inside the engine, so
// whenever the game is not over, the client must act. The engine judges
// every move; this file only asks and passes the views on.
import {
  PlayerStatus,
  isInvalid,
  sendMove,
  setSizesOf,
  startGameSession,
  viewFor,
} from "mystery-game-engine";

import { CLIENT_ID } from "./client-games.js";
import { formatItems } from "../formatting.js";
import { text } from "../texts.js";

/** The client flows have no time limit, so the time never matters. */
const NOW = 0;

/** @typedef {import("../../commands.js").CommandContext} CommandContext */
/** @typedef {ReturnType<typeof startGameSession>} GameSession */
/** @typedef {ReturnType<typeof viewFor>} SessionView */
/**
 * @typedef {object} RoundPlay
 * @property {(view: SessionView) => Promise<unknown | null>} askMove The
 *   client's next move, or null when input ended.
 * @property {(view: SessionView) => void} showView Prints what is new in it.
 * @property {string} invalidKey The text for a move the engine refused.
 */

/**
 * Starts the game, or prints why the engine cannot play it.
 *
 * @example
 * const session = startRound(guessGame(sizes), context);
 *
 * @param {object} settings
 * @param {CommandContext} context
 * @returns {GameSession | null}
 */
export function startRound(settings, { terminal, randomInteger, debugLog }) {
  const session = startGameSession(settings, NOW, randomInteger);
  if (isInvalid(session)) {
    terminal.print(text("play.cannotPlay", { reason: session.reason }));
    return null;
  }
  // Only the debug lines show the hidden sets: they are for whoever debugs.
  const { subsets, remainingItemSet } = session.partition;
  const sizes = setSizesOf(settings);
  debugLog("play.start", { sizes, subsets, remainingItemSet });
  return session;
}

/**
 * Asks for moves until the game is over. A move the engine refuses changes
 * nothing, so asking again is safe.
 *
 * @example
 * const view = await playRound(session, context, roundPlay); // null when input ended
 *
 * @param {GameSession} session
 * @param {CommandContext} context
 * @param {RoundPlay} play
 * @returns {Promise<SessionView | null>} The last view, or null when input ended.
 */
export async function playRound(session, context, play) {
  let view = viewFor(session, CLIENT_ID, NOW, context.randomInteger);
  play.showView(view);
  while (!view.isGameOver) {
    const move = await play.askMove(view);
    if (move === null) {
      return null;
    }
    view = sendClientMove(session, move, context, play) ?? view;
  }
  return view;
}

/**
 * @param {GameSession} session
 * @param {unknown} move
 * @param {CommandContext} context
 * @param {RoundPlay} play
 * @returns {SessionView | null} The new view, or null after printing why the
 *   engine refused the move.
 */
function sendClientMove(session, move, { terminal, randomInteger }, play) {
  const answer = sendMove(session, CLIENT_ID, move, NOW, randomInteger);
  if (isInvalid(answer)) {
    terminal.print(text(play.invalidKey, { reason: answer.reason }));
    return null;
  }
  play.showView(answer);
  return answer;
}

/**
 * Asks until the line reads as a move, or input ends.
 *
 * @example
 * await askUntilRead(terminal, "guess.prompt", "play.notNumbers", readItems);
 *
 * @param {import("../../commands.js").Terminal} terminal
 * @param {string} promptKey
 * @param {string} hintKey Printed when the line does not read as a move.
 * @param {(line: string) => unknown | null} read
 * @returns {Promise<unknown | null>} Null when input ended.
 */
export async function askUntilRead(terminal, promptKey, hintKey, read) {
  for (;;) {
    const line = await terminal.ask(text(promptKey));
    if (line === null) {
      return null;
    }
    const move = read(line);
    if (move !== null) {
      return move;
    }
    terminal.print(text(hintKey));
  }
}

/**
 * Prints each turn once, as a view holds every finished turn again. The
 * first view is announced before any turn.
 *
 * @example
 * const showView = newTurnPrinter(announce, (turn) => terminal.print(formatTurn(turn)));
 *
 * @param {(view: SessionView) => void} announce
 * @param {(turn: SessionView["player"]["playedTurns"][number], view: SessionView) => void} printTurn
 * @returns {(view: SessionView) => void}
 */
export function newTurnPrinter(announce, printTurn) {
  let printed = null;
  return (view) => {
    if (printed === null) {
      announce(view);
      printed = 0;
    }
    const turns = view.player.playedTurns;
    turns.slice(printed).forEach((turn) => printTurn(turn, view));
    printed = turns.length;
  };
}

/**
 * The end of a game that somebody won: the Final Answer Set, which every
 * player sees then, and the winner. A winner who never gave a Final Answer
 * is the last player left.
 *
 * @example
 * reportWinner(lastView, context); // "Final Answer Set: 2 7 9", "Winner: player 3"
 *
 * @param {SessionView} view The last one: the game is over, with a winner.
 * @param {CommandContext} context
 */
export function reportWinner({ player }, { terminal, debugLog }) {
  const winner = player.players.find(
    ({ status }) => status === PlayerStatus.Winner,
  );
  const { position } = winner;
  const answered = player.playedTurns.some(
    (turn) => turn.position === position,
  );
  if (!answered) {
    terminal.print(text("finalAnswer.lastPlayer", { position }));
  }
  const items = formatItems(player.finalAnswerSet);
  terminal.print(text("finalAnswer.answerSet", { items }));
  terminal.print(text("finalAnswer.winner", { position }));
  debugLog("play.end", { winnerPosition: position });
}
