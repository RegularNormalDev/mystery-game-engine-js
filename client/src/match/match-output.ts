// Plain-text formatting of a match's turns.
import { FinalAnswerOutcome, GuessAction, Hidden } from "mystery-game-engine";

import type {
  GuessOutcome,
  PlayedTurn,
  PlayerView,
  SessionView,
} from "mystery-game-engine";
import { guessOutcomeOf } from "../shared/game/guess-game.ts";
import { itemsOf } from "../shared/game/read-items.ts";
import type { RevealStep } from "../shared/view/animation.ts";
import { formatItems } from "../shared/view/formatting.ts";
import { outOfTimeLine } from "../shared/game/session-game.ts";
import {
  guessSteps,
  skipSteps,
  verdictStep,
} from "../shared/game/turn-report.ts";
import { text } from "../shared/view/texts.ts";
import type { TurnReport } from "../shared/game/turn-report.ts";

/**
 * One finished turn, as the player who looks at it may know it.
 *
 * @example
 * formatTurn(view.playedTurns[0]); // "Player 1 guesses 1 2 3: player 2 shows 3"
 */
export function formatTurn(turn: PlayedTurn): string {
  const { action, move, outcome } = turn;
  if (action === null) {
    return outOfTimeLine(turn.position);
  }
  const position = action.actorPosition;
  const items = formatItems(itemsOf(move));
  if (action.kind !== GuessAction) {
    return text("match.answerTurn", { position, items, outcome });
  }
  const responses = formatResponses(guessOutcomeOf(turn)).join(", ");
  return text("match.guessTurn", { position, items, responses });
}

/**
 * A finished turn as the client may know it: its line, and with animation
 * its head and its steps, revealed one by one.
 *
 * @example
 * reportTurn(turn, view).head; // "Player 1 guesses 1 2 3"
 */
export function reportTurn(
  turn: PlayedTurn,
  { player }: SessionView,
): TurnReport {
  const line = formatTurn(turn);
  if (turn.action === null) {
    return { line, head: null, steps: [] };
  }
  const { action, move, outcome } = turn;
  const position = action.actorPosition;
  const items = formatItems(itemsOf(move));
  const deciding = decidingOf(position, player.position);
  if (action.kind === GuessAction) {
    const head = text("play.guessHead", { position, items });
    const steps = guessSteps(guessOutcomeOf(turn), player.position);
    return { line, head, deciding, steps };
  }
  const head = text("play.answerHead", { position, items });
  return { line, head, deciding, steps: [answerStep(outcome)] };
}

/** @param outcome What the engine gave the Final Answer. */
function answerStep(outcome: unknown): RevealStep {
  return verdictStep(outcome === FinalAnswerOutcome.Won, String(outcome));
}

/**
 * The guess the client must respond to, and the players who skipped it
 * before: the part of the turn that is already known.
 *
 * @example
 * openReport(view).head; // "Player 3 guesses 6 3 5"
 *
 * @returns Null on the client's own turn.
 */
export function openReport({ player }: SessionView): TurnReport | null {
  const { subTurn } = player;
  if (subTurn === null || subTurn.mainAction.kind !== GuessAction) {
    return null;
  }
  const position = subTurn.mainAction.actorPosition;
  const items = formatItems(itemsOf(subTurn.mainMove));
  const head = text("play.guessHead", { position, items });
  const steps = skipSteps(subTurn.actedPositions);
  const deciding = decidingOf(position, player.position);
  return { line: head, head, deciding, steps };
}

/**
 * @param actor Who played the main action.
 * @param viewer The client's position.
 * @returns What a bot's turn says while it decides; null for
 *   the client's own.
 */
function decidingOf(actor: number, viewer: number): string | null {
  return actor === viewer ? null : text("play.deciding", { position: actor });
}

function formatResponses({
  skippedBy,
  shownBy,
  shownItem,
}: GuessOutcome): readonly string[] {
  const skips = skippedBy.map((position) => text("match.skips", { position }));
  if (shownBy === null) {
    return skips;
  }
  const key = shownItem === Hidden ? "match.showsHidden" : "match.shows";
  return [...skips, text(key, { position: shownBy, item: shownItem })];
}

/** Whose guesses to look for, and where. */
type GuessesView = {
  readonly player: Pick<PlayerView, "position" | "playedTurns">;
};

/**
 * The items shown to the client's own guesses, so far, each once: the only
 * items of other players the client may know.
 *
 * @example
 * shownToYou(view); // ["4 by player 3", "1 by player 1"]
 */
export function shownToYou({ player }: GuessesView): readonly string[] {
  const lines = player.playedTurns
    .filter(
      ({ action }) =>
        action?.kind === GuessAction &&
        action.actorPosition === player.position,
    )
    .map(guessOutcomeOf)
    .filter(({ shownBy }) => shownBy !== null)
    .map(({ shownBy, shownItem }) =>
      text("match.shownBy", { item: shownItem, position: shownBy }),
    );
  return [...new Set(lines)];
}
