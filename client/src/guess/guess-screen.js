// The guess flow in the menu: which settings it offers and what plays it.
import { GUESS_GAME_FIELDS } from "../shared/game/guess-game.js";
import { text } from "../shared/view/texts.js";
import { playGuess } from "./play-guess.js";

/** @type {import("../shared/menu/flow-screen.js").FlowScreen} */
export const GUESS_SCREEN = {
  command: "play-guess",
  title: text("guess.title"),
  about: text("guess.about").split("\n"),
  fields: GUESS_GAME_FIELDS,
  play: playGuess,
};
