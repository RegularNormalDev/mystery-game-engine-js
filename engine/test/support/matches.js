// Plays the moves of a match test without spelling out every response.
import { GuessAction } from "../../src/action/guess/guess.js";
import {
  allowedResponses,
  matchingItems,
} from "../../src/action/guessing-response/guessing-response.js";
import { currentResponder } from "../../src/turn/sub-turn.js";
import { playMainAction, respondToGuess } from "../../src/turn/turn-flow.js";

const lowest = (low) => low;

/** The current player guesses, and each asked player shows their first match. */
export function guessTurn(match, partition, guess) {
  const chosen = { kind: GuessAction, move: guess };
  let after = playMainAction(match, partition, chosen, lowest);
  while (after.subTurn !== null) {
    const position = currentResponder(after.subTurn);
    const matching = matchingItems(partition, position, guess);
    const [response] = allowedResponses(matching);
    after = respondToGuess(after, partition, response, lowest);
  }
  return after;
}

/** Plays `turns` guess turns of `guess`, each on the match the one before returned. */
export function guessTurns(match, partition, guess, turns) {
  let after = match;
  for (let turn = 0; turn < turns; turn += 1) {
    after = guessTurn(after, partition, guess);
  }
  return after;
}
