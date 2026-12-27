// Plain-text formatting of a match's turns.
import { FinalAnswerOutcome, GuessAction, Hidden } from "mystery-game-engine";

import { formatItems } from "../shared/view/formatting.js";
import { outOfTimeLine } from "../shared/round/session-round.js";
import {
  guessSteps,
  skipSteps,
  verdictStep,
} from "../shared/round/turn-report.js";
import { text } from "../shared/view/texts.js";

/** @typedef {import("../shared/round/session-round.js").SessionView["player"]["playedTurns"][number]} PlayedTurn */

/**
 * One finished turn, as the player who looks at it may know it.
 *
 * @example
 * formatTurn(view.playedTurns[0]); // "Player 1 guesses 1 2 3: player 2 shows 3"
 *
 * @param {PlayedTurn} turn
 * @returns {string}
 */
export function formatTurn(turn) {
  const { action, move, outcome } = turn;
  const lost = outOfTimeLine(turn);
  if (lost !== null) {
    return lost;
  }
  const position = action.actorPosition;
  const items = formatItems(move);
  if (action.kind !== GuessAction) {
    return text("match.answerTurn", { position, items, outcome });
  }
  const responses = formatResponses(outcome).join(", ");
  return text("match.guessTurn", { position, items, responses });
}

/**
 * A finished turn as the client may know it: its line, and with animation
 * its head and its steps, revealed one by one.
 *
 * @example
 * reportTurn(turn, view).head; // "Player 1 guesses 1 2 3"
 *
 * @param {PlayedTurn} turn
 * @param {import("../shared/round/session-round.js").SessionView} view
 * @returns {import("../shared/round/turn-report.js").TurnReport}
 */
export function reportTurn(turn, { player }) {
  const line = formatTurn(turn);
  if (turn.action === null) {
    return { line, head: null, steps: [] };
  }
  const { action, move, outcome } = turn;
  const position = action.actorPosition;
  const items = formatItems(move);
  const deciding = decidingOf(position, player.position);
  if (action.kind !== GuessAction) {
    const head = text("play.answerHead", { position, items });
    const won = outcome === FinalAnswerOutcome.Won;
    return { line, head, deciding, steps: [verdictStep(won, outcome)] };
  }
  const head = text("play.guessHead", { position, items });
  const steps = guessSteps(outcome, player.position);
  return { line, head, deciding, steps };
}

/**
 * The guess the client must respond to, and the players who skipped it
 * before: the part of the turn that is already known.
 *
 * @example
 * openReport(view).head; // "Player 3 guesses 6 3 5"
 *
 * @param {import("../shared/round/session-round.js").SessionView} view
 * @returns {import("../shared/round/turn-report.js").TurnReport | null} Null
 *   on the client's own turn.
 */
export function openReport({ player }) {
  const { subTurn } = player;
  if (subTurn === null || subTurn.mainAction.kind !== GuessAction) {
    return null;
  }
  const position = subTurn.mainAction.actorPosition;
  const items = formatItems(subTurn.mainMove);
  const head = text("play.guessHead", { position, items });
  const steps = skipSteps(subTurn.actedPositions);
  const deciding = decidingOf(position, player.position);
  return { line: head, head, deciding, steps };
}

/**
 * @param {number} actor Who played the main action.
 * @param {number} viewer The client's position.
 * @returns {string | null} What a bot's turn says while it decides; null for
 *   the client's own.
 */
function decidingOf(actor, viewer) {
  return actor === viewer ? null : text("play.deciding", { position: actor });
}

/**
 * @param {{ skippedBy: number[], shownBy: number | null, shownItem: number | string | null }} outcome
 * @returns {string[]}
 */
function formatResponses({ skippedBy, shownBy, shownItem }) {
  const skips = skippedBy.map((position) => text("match.skips", { position }));
  if (shownBy === null) {
    return skips;
  }
  const key = shownItem === Hidden ? "match.showsHidden" : "match.shows";
  return [...skips, text(key, { position: shownBy, item: shownItem })];
}

/**
 * The items shown to the client's own guesses, so far, each once: the only
 * items of other players the client may know.
 *
 * @example
 * shownToYou(view); // ["4 by player 3", "1 by player 1"]
 *
 * @param {import("../shared/round/session-round.js").SessionView} view
 * @returns {string[]}
 */
export function shownToYou({ player }) {
  return player.playedTurns
    .filter(
      ({ action, outcome }) =>
        action?.kind === GuessAction &&
        action.actorPosition === player.position &&
        outcome.shownBy !== null,
    )
    .map(({ outcome }) =>
      text("match.shownBy", {
        item: outcome.shownItem,
        position: outcome.shownBy,
      }),
    )
    .filter((line, index, lines) => lines.indexOf(line) === index);
}
