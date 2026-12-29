// The guess flow in the menu: which settings it offers and what plays it.
import { GUESS_GAME_FIELDS } from "../shared/game/guess-game.ts";
import { text } from "../shared/view/texts.ts";
import { playGuess } from "./play-guess.ts";
import type { FlowScreen } from "../shared/menu/flow-screen.ts";

export const GUESS_SCREEN: FlowScreen = {
  command: "play-guess",
  title: text("guess.title"),
  about: text("guess.about").split("\n"),
  fields: GUESS_GAME_FIELDS,
  play: playGuess,
};
