// Plays one game of the engine for the client: it starts the session, asks
// for the client's moves and sends them. The bots act inside the engine, so
// whenever the game is not over, the client must act. The engine judges
// every move; this file only asks and passes the views on.
import {
  FinalAnswerAction,
  Hidden,
  PlayerStatus,
  isInvalid,
  sendMove,
  setSizesOf,
  startGameSession,
  viewFor,
} from "mystery-game-engine";

import { CLIENT_ID } from "./client-games.ts";
import { TIME_UP } from "../terminal/key-terminal.ts";
import {
  NOTHING_ON_SCREEN,
  printOpenTurn,
  printParagraph,
  printReport,
} from "./turn-report.ts";
import type {
  GameSession,
  GameSettings,
  PlayedTurn,
  Player,
  PlayerView,
  SessionView,
} from "mystery-game-engine";
import { formatItems } from "../view/formatting.ts";
import { text } from "../view/texts.ts";
import type { CommandContext, Terminal } from "../../program/commands.js";
import type { Timer } from "../terminal/key-terminal.ts";
import type { OnScreen, TurnReport } from "./turn-report.ts";

export type GamePlay = {
  /**
   * The client's next move, null when input ended, or TIME_UP when the
   * countdown of the timer ran out first.
   */
  readonly askMove: (view: SessionView, timer?: Timer) => Promise<unknown>;
  /** Prints what is new in it. */
  readonly showView: (view: SessionView) => void | Promise<void>;
  /** Prints, before a prompt, what is known of the turn still open. */
  readonly showOpen?: (view: SessionView) => Promise<void>;
  /**
   * Prints, before each prompt, what the client should not have to scroll back
   * for.
   */
  readonly remind?: (view: SessionView) => void;
  /** The text for a move the engine refused. */
  readonly invalidKey: string;
};

/**
 * Starts the game, or prints why the engine cannot play it.
 *
 * @example
 * const session = startGame(guessGame(sizes), context);
 */
export function startGame(
  settings: GameSettings,
  context: CommandContext,
): GameSession | null {
  const { terminal, seed, debugLog } = context;
  const session = startGameSession(settings, context.now(), seed);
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
 * time left counts down on the prompt, and at 0 the game goes on by itself.
 *
 * @example
 * const view = await playGame(session, context, gamePlay); // null when input ended
 *
 * @returns The last view, or null when input ended.
 */
export async function playGame(
  session: GameSession,
  context: CommandContext,
  play: GamePlay,
): Promise<SessionView | null> {
  let view = clientView(session, context.now());
  await play.showView(view);
  let changed = true;
  while (!view.isGameOver) {
    const move = await askForMove(view, changed, context, play);
    if (move === null) {
      return null;
    }
    const next = await answerToMove(session, view, move, context, play);
    changed = next !== view;
    view = next;
  }
  return view;
}

/** @param changed Whether something happened since the last prompt. */
async function askForMove(
  view: SessionView,
  changed: boolean,
  context: CommandContext,
  play: GamePlay,
): Promise<unknown> {
  if (changed) {
    await printPromptBlock(view, context, play);
  }
  return play.askMove(view, timeLeft(view, context));
}

/**
 * A blank line, then the reminder, if the play has one, and a blank line
 * between it and the prompt; then what is known of a turn still open. Only
 * when something happened since the last prompt: after a refused move the
 * prompt comes again at once.
 */
async function printPromptBlock(
  view: SessionView,
  { terminal }: CommandContext,
  play: GamePlay,
): Promise<void> {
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
 * @returns Undefined without a countdown.
 */
function timeLeft(
  { timeEndsAt }: SessionView,
  { terminal, now, animation }: CommandContext,
): Timer | undefined {
  if (timeEndsAt === null) {
    return undefined;
  }
  if (animation.enabled) {
    const label = (seconds: number) => text("play.countdown", { seconds });
    return { endsAt: timeEndsAt, now, label };
  }
  const seconds = Math.max(0, Math.ceil(timeEndsAt - now()));
  terminal.print(text("play.timeLeft", { seconds }));
  return undefined;
}

/**
 * One time for the check and the move, so the time cannot end in between.
 *
 * @param view The one the move was asked from.
 * @returns The view to go on from.
 */
async function answerToMove(
  session: GameSession,
  view: SessionView,
  move: unknown,
  context: CommandContext,
  play: GamePlay,
): Promise<SessionView> {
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
 * @param key Why no move was sent.
 */
async function lateView(
  session: GameSession,
  now: number,
  key: string,
  context: CommandContext,
  play: GamePlay,
): Promise<SessionView> {
  context.terminal.print(text(key));
  const late = clientView(session, now);
  await play.showView(late);
  return late;
}

/**
 * @returns The new view, or null after printing
 *   why the engine refused the move.
 */
async function sendClientMove(
  session: GameSession,
  move: unknown,
  now: number,
  context: CommandContext,
  play: GamePlay,
): Promise<SessionView | null> {
  const { terminal } = context;
  const answer = sendMove(session, CLIENT_ID, move, now);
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
 * @param hintKey Printed when the line does not read as a move.
 * @param timer The countdown, which goes on across the asks.
 * @returns Null when input ended; TIME_UP when
 *   the countdown ran out.
 */
export async function askUntilRead<Move>(
  terminal: Terminal,
  promptKey: string,
  hintKey: string,
  read: (line: string) => Move | null,
  timer?: Timer,
): Promise<Move | null | typeof TIME_UP> {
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

type TurnPrinter = {
  readonly showView: (view: SessionView) => Promise<void>;
  readonly showOpen: (report: TurnReport | null) => Promise<void>;
};

/** What a printer remembers between two views. */
type PrinterState = {
  announced: boolean;
  /** How many turns. */
  printed: number;
  onScreen: OnScreen;
};

/**
 * Prints each turn once, as a paragraph of its own, as a view holds every
 * finished turn again. The first view is announced before any turn. With
 * animation, showOpen reveals a turn still open before the client's prompt;
 * when it ends, only the rest of it is printed.
 *
 * @example
 * const printer = newTurnPrinter(context, announce, reportTurn);
 * await printer.showView(view);
 */
export function newTurnPrinter(
  context: CommandContext,
  announce: (view: SessionView) => void | Promise<void>,
  reportTurn: (turn: PlayedTurn, view: SessionView) => TurnReport,
): TurnPrinter {
  const state = printerState();
  const showView = async (view: SessionView) => {
    if (!state.announced) {
      await announce(view);
      state.announced = true;
    }
    const turns = view.player.playedTurns.slice(state.printed);
    const reports = turns.map((turn) => reportTurn(turn, view));
    await printTurns(reports, context, state);
  };
  return { showView, showOpen: (report) => showOpen(report, context, state) };
}

/** Before the first view. */
function printerState(): PrinterState {
  return { announced: false, printed: 0, onScreen: NOTHING_ON_SCREEN };
}

async function printTurns(
  reports: readonly TurnReport[],
  context: CommandContext,
  state: PrinterState,
): Promise<void> {
  state.printed += reports.length;
  for (const report of reports) {
    await printReport(report, context, state.onScreen);
    state.onScreen = NOTHING_ON_SCREEN;
  }
}

/**
 * With animation, the part of a turn still open that is new; remembered, so
 * the finished turn leaves it out.
 */
async function showOpen(
  report: TurnReport | null,
  context: CommandContext,
  state: PrinterState,
): Promise<void> {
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
 * @returns Null for a turn that was played.
 */
export function outOfTimeLine({ action, position }: PlayedTurn): string | null {
  return action === null ? text("play.outOfTime", { position }) : null;
}

/** What reportWinner reads of the last view: the game is over, with a winner. */
type EndedView = {
  readonly player: Pick<
    PlayerView,
    "finalAnswerSet" | "players" | "playedTurns"
  >;
};

/**
 * The end of a game that somebody won: the Final Answer Set, which every
 * player sees then, and the winner. A winner who never gave a Final Answer
 * is the last player left.
 *
 * @example
 * await reportWinner(lastView, context); // "Final Answer Set: 2 7 9", "Winner: player 3"
 */
export async function reportWinner(
  { player }: EndedView,
  context: Pick<CommandContext, "terminal" | "animation" | "debugLog">,
): Promise<void> {
  const position = winnerPosition(player.players);
  const answered = player.playedTurns.some(
    ({ action }) =>
      action?.kind === FinalAnswerAction && action.actorPosition === position,
  );
  const items = formatItems(revealed(player.finalAnswerSet));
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
 */
export function printGlobalItemSet(
  { globalItemSet }: Pick<PlayerView, "globalItemSet">,
  terminal: Terminal,
): void {
  terminal.print(
    text("play.globalItemSet", { items: formatItems(globalItemSet) }),
  );
}

/** The client plays every game it starts, so it always has a view. */
function clientView(session: GameSession, now: number): SessionView {
  const view = viewFor(session, CLIENT_ID, now);
  if (isInvalid(view)) {
    throw new Error(`the client has no view: ${view.reason}`);
  }
  return view;
}

function winnerPosition(players: readonly Player[]): number {
  const winner = players.find(({ status }) => status === PlayerStatus.Winner);
  if (winner === undefined) {
    const received = JSON.stringify(players);
    throw new Error(`nobody won: expected a winner, got ${received}`);
  }
  return winner.position;
}

/**
 * What the engine shows only at the end of a game.
 *
 * @example
 * revealed(lastView.partition).remainingItemSet; // [2, 6]
 *
 * @throws {Error} When it is still hidden: the game is not over.
 */
export function revealed<Shown>(shown: Shown | typeof Hidden): Shown {
  if (shown === Hidden) {
    throw new Error("it is still hidden: expected the last view of a game");
  }
  return shown;
}
