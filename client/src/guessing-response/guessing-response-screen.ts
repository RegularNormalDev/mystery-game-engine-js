// The guessing response flow in the menu: which settings it offers and what plays it.
import { GUESS_GAME_FIELDS } from "../shared/game/guess-game.ts";
import { playGuessingResponse } from "./play-guessing-response.ts";
import { text } from "../shared/view/texts.ts";
import type { FlowScreen } from "../shared/menu/flow-screen.ts";

export const GUESSING_RESPONSE_SCREEN: FlowScreen = {
  command: "play-guessing-response",
  title: text("guessingResponse.title"),
  about: text("guessingResponse.about").split("\n"),
  fields: GUESS_GAME_FIELDS,
  play: playGuessingResponse,
};
