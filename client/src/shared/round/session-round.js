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
import { TIME_UP } from "../terminal/key-terminal.js";
import {
  NOTHING_ON_SCREEN,
  printOpenTurn,
  printParagraph,
  printReport,
} from "./turn-report.js";
import { formatItems } from "../view/formatting.js";
import { text } from "../view/texts.js";

/** @typedef {import("../../program/commands.js").CommandContext} CommandContext */
/** @typedef {import("../terminal/key-terminal.js").Timer} Timer */
/** @typedef {ReturnType<typeof startGameSession>} GameSession */
/** @typedef {ReturnType<typeof viewFor>} SessionView */
/**
 * @typedef {object} RoundPlay
 * @property {(view: SessionView, timer?: Timer) => Promise<unknown | null>} askMove
 *   The client's next move, null when input ended, or TIME_UP when the
 *   countdown of the timer ran out first.
 * @property {(view: SessionView) => void | Promise<void>} showView Prints what is new in it.
 * @property {(view: SessionView) => Promise<void>} [showOpen] Prints, before
 *   a prompt, what is known of the turn still open.
 * @property {(view: SessionView) => void} [remind] Prints, before each
 *   prompt, what the client should not have to scroll back for.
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
export function startRound(settings, context) {
  const { terminal, randomInteger, debugLog } = context;
  const session = startGameSession(settings, context.now(), randomInteger);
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
 * Asks for moves until the game is over. Each prompt starts a paragraph,
 * with the reminder of the play. A move the engine refuses changes
 * nothing, so it is asked again at once, without the reminder. A move typed after the time ended is not
 * sent: the engine has already played that turn (D91). With animation, the
 * time left counts down on the prompt, and at 0 the round goes on by itself.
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
  let view = viewFor(session, CLIENT_ID, context.now(), context.randomInteger);
  await play.showView(view);
  let changed = true;
  while (!view.isGameOver) {
    if (changed) {
      await printPromptBlock(view, context, play);
    }
    const move = await play.askMove(view, timeLeft(view, context));
    if (move === null) {
      return null;
    }
    const next = await answerToMove(session, view, move, context, play);
    changed = next !== view;
    view = next;
  }
  return view;
}

/**
 * A blank line, then the reminder, if the play has one, and a blank line
 * between it and the prompt; then what is known of a turn still open. Only
 * when something happened since the last prompt: after a refused move the
 * prompt comes again at once.
 *
 * @param {SessionView} view
 * @param {CommandContext} context
 * @param {RoundPlay} play
 */
async function printPromptBlock(view, { terminal }, play) {
  terminal.print("");
  if (play.remind) {
    play.remind(view);
    terminal.print("");
  }
  await play.showOpen?.(view);
}

/**
 * Prints the time left once, or, with animation, gives the timer that
 * counts it down on the prompt.
 *
 * @param {SessionView} view
 * @param {CommandContext} context
 * @returns {Timer | undefined} Undefined without a countdown.
 */
function timeLeft({ timeEndsAt }, { terminal, now, animation }) {
  if (timeEndsAt === null) {
    return undefined;
  }
  if (animation.enabled) {
    const label = (seconds) => text("play.countdown", { seconds });
    return { endsAt: timeEndsAt, now, label };
  }
  const seconds = Math.max(0, Math.ceil(timeEndsAt - now()));
  terminal.print(text("play.timeLeft", { seconds }));
  return undefined;
}

/**
 * One time for the check and the move, so the time cannot end in between.
 *
 * @param {GameSession} session
 * @param {SessionView} view The one the move was asked from.
 * @param {unknown} move
 * @param {CommandContext} context
 * @param {RoundPlay} play
 * @returns {Promise<SessionView>} The view to go on from.
 */
async function answerToMove(session, view, move, context, play) {
  const now = context.now();
  if (move === TIME_UP) {
    return lateView(session, now, "play.timeOver", context, play);
  }
  if (view.timeEndsAt === null || now < view.timeEndsAt) {
    return (await sendClientMove(session, move, now, context, play)) ?? view;
  }
  return lateView(session, now, "play.timeUp", context, play);
}

/**
 * The time ended before a move was sent: the engine has played the turn.
 *
 * @param {GameSession} session
 * @param {number} now
 * @param {string} key Why no move was sent.
 * @param {CommandContext} context
 * @param {RoundPlay} play
 * @returns {Promise<SessionView>}
 */
async function lateView(session, now, key, context, play) {
  context.terminal.print(text(key));
  const late = viewFor(session, CLIENT_ID, now, context.randomInteger);
  await play.showView(late);
  return late;
}

/**
 * @param {GameSession} session
 * @param {unknown} move
 * @param {number} now
 * @param {CommandContext} context
 * @param {RoundPlay} play
 * @returns {Promise<SessionView | null>} The new view, or null after printing
 *   why the engine refused the move.
 */
async function sendClientMove(session, move, now, context, play) {
  const { terminal, randomInteger } = context;
  const answer = sendMove(session, CLIENT_ID, move, now, randomInteger);
  if (isInvalid(answer)) {
    terminal.print(text(play.invalidKey, { reason: answer.reason }));
    return null;
  }
  await play.showView(answer);
  return answer;
}

/**
 * Asks until the line reads as a move, or input ends.
 *
 * @example
 * await askUntilRead(terminal, "guess.prompt", "play.notNumbers", readItems);
 *
 * @param {import("../../program/commands.js").Terminal} terminal
 * @param {string} promptKey
 * @param {string} hintKey Printed when the line does not read as a move.
 * @param {(line: string) => unknown | null} read
 * @param {Timer} [timer] The countdown, which goes on across the asks.
 * @returns {Promise<unknown | null>} Null when input ended; TIME_UP when
 *   the countdown ran out.
 */
export async function askUntilRead(terminal, promptKey, hintKey, read, timer) {
  for (;;) {
    const line = await terminal.ask(text(promptKey), timer);
    if (line === null || line === TIME_UP) {
      return line;
    }
    const move = read(line);
    if (move !== null) {
      return move;
    }
    terminal.print(text(hintKey));
  }
}

/**
 * Prints each turn once, as a paragraph of its own, as a view holds every
 * finished turn again. The first view is announced before any turn. With
 * animation, showOpen reveals a turn still open before the client's prompt;
 * when it ends, only the rest of it is printed.
 *
 * @example
 * const printer = newTurnPrinter(context, announce, reportTurn);
 * await printer.showView(view);
 *
 * @param {CommandContext} context
 * @param {(view: SessionView) => void | Promise<void>} announce
 * @param {(turn: SessionView["player"]["playedTurns"][number], view: SessionView) => import("./turn-report.js").TurnReport} reportTurn
 * @returns {{ showView: (view: SessionView) => Promise<void>, showOpen: (report: import("./turn-report.js").TurnReport | null) => Promise<void> }}
 */
export function newTurnPrinter(context, announce, reportTurn) {
  const state = { printed: null, onScreen: NOTHING_ON_SCREEN };
  const showView = async (view) => {
    if (state.printed === null) {
      await announce(view);
      state.printed = 0;
    }
    const turns = view.player.playedTurns.slice(state.printed);
    state.printed += turns.length;
    for (const turn of turns) {
      await printReport(reportTurn(turn, view), context, state.onScreen);
      state.onScreen = NOTHING_ON_SCREEN;
    }
  };
  return { showView, showOpen: (report) => showOpen(report, context, state) };
}

/**
 * With animation, the part of a turn still open that is new; remembered, so
 * the finished turn leaves it out.
 *
 * @param {import("./turn-report.js").TurnReport | null} report
 * @param {CommandContext} context
 * @param {{ onScreen: import("./turn-report.js").OnScreen }} state
 */
async function showOpen(report, context, state) {
  if (report !== null && context.animation.lists) {
    state.onScreen = await printOpenTurn(report, context, state.onScreen);
  }
}

/**
 * The line of a main turn whose time ran out: it has no action and no move.
 *
 * @example
 * outOfTimeLine(turn); // "Player 1 ran out of time and lost the turn."
 *
 * @param {SessionView["player"]["playedTurns"][number]} turn
 * @returns {string | null} Null for a turn that was played.
 */
export function outOfTimeLine({ action, position }) {
  return action === null ? text("play.outOfTime", { position }) : null;
}

/**
 * The end of a game that somebody won: the Final Answer Set, which every
 * player sees then, and the winner. A winner who never gave a Final Answer
 * is the last player left.
 *
 * @example
 * await reportWinner(lastView, context); // "Final Answer Set: 2 7 9", "Winner: player 3"
 *
 * @param {SessionView} view The last one: the game is over, with a winner.
 * @param {CommandContext} context
 */
export async function reportWinner({ player }, context) {
  const winner = player.players.find(
    ({ status }) => status === PlayerStatus.Winner,
  );
  const { position } = winner;
  const answered = player.playedTurns.some(
    (turn) => turn.position === position,
  );
  const items = formatItems(player.finalAnswerSet);
  await printParagraph(
    [
      ...(answered ? [] : [text("finalAnswer.lastPlayer", { position })]),
      text("finalAnswer.answerSet", { items }),
      text("finalAnswer.winner", { position }),
    ],
    context,
  );
  context.debugLog("play.end", { winnerPosition: position });
}

/**
 * The items of the game, to remind them before a prompt.
 *
 * @example
 * printGlobalItemSet(view.player, terminal); // "Global Item Set: 1 2 3"
 *
 * @param {SessionView["player"]} player
 * @param {import("../../program/commands.js").Terminal} terminal
 */
export function printGlobalItemSet({ globalItemSet }, terminal) {
  terminal.print(
    text("play.globalItemSet", { items: formatItems(globalItemSet) }),
  );
}
