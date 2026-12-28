// The guessing response flow in the menu: which settings it offers and what plays it.
import { GUESS_GAME_FIELDS } from "../shared/game/guess-game.js";
import { playGuessingResponse } from "./play-guessing-response.js";
import { text } from "../shared/view/texts.js";

/** @type {import("../shared/menu/flow-screen.js").FlowScreen} */
export const GUESSING_RESPONSE_SCREEN = {
  command: "play-guessing-response",
  title: text("guessingResponse.title"),
  about: text("guessingResponse.about").split("\n"),
  fields: GUESS_GAME_FIELDS,
  play: playGuessingResponse,
};
