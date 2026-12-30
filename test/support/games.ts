// Settings shared by the cases of game-settings and game-session
// (prototype/deliverable5/interaction2/game).
import { GuessAction } from "../../src/action/guess.ts";
import { completeGame } from "../../src/game/game-settings.ts";
import type { GameSettings } from "../../src/game/game-settings.ts";

/** A whole match of 4 players of the client. */
export const Four: GameSettings = completeGame(["a", "b", "c", "d"]);

/** A tutorial of the guess, with the smallest sizes: `a` at 1, and a bot at 2. */
export const Guess1: GameSettings = Object.freeze({
  ...completeGame(["a"]),
  botCount: 1,
  finalAnswerSetSize: 1,
  playerSetSize: 1,
  mainActions: [GuessAction],
  chosenPositions: [1],
  mainTurnLimit: 1,
  showSetsAtEnd: true,
});
