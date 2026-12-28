// How to play: a short overview of the game, then one practice per action.
// Each practice is the flow screen that also plays from the command line;
// this file only says what each action is.
import { FINAL_ANSWER_SCREEN } from "../final-answer/final-answer-screen.js";
import { GUESS_SCREEN } from "../guess/guess-screen.js";
import { GUESSING_RESPONSE_SCREEN } from "../guessing-response/guessing-response-screen.js";
import { runFlowScreen } from "../shared/menu/flow-screen.js";
import { BACK, EXIT, runMenu } from "../shared/menu/menu-widget.js";
import { text } from "../shared/view/texts.js";

/** @typedef {import("../shared/terminal/key-terminal.js").KeyTerminal} KeyTerminal */
/** @typedef {import("../shared/menu/flow-screen.js").Session} Session */

const TITLE = text("howToPlay.title");

const HOW_TO_PLAY_MENU = {
  title: TITLE,
  details: text("howToPlay.overview").split("\n"),
  items: [
    {
      label: text("howToPlay.actions.finalAnswer"),
      value: FINAL_ANSWER_SCREEN,
      hint: text("howToPlay.hints.finalAnswer"),
    },
    {
      label: text("howToPlay.actions.guess"),
      value: GUESS_SCREEN,
      hint: text("howToPlay.hints.guess"),
    },
    {
      label: text("howToPlay.actions.guessingResponse"),
      value: GUESSING_RESPONSE_SCREEN,
      hint: text("howToPlay.hints.guessingResponse"),
    },
    { label: text("menu.backToMain"), value: BACK },
  ],
};

/**
 * Shows How to play until the user goes back or leaves the program.
 *
 * @example
 * await runHowToPlay(terminal, session); // BACK or EXIT
 *
 * @param {KeyTerminal} terminal
 * @param {Session} session
 * @returns {Promise<symbol>} BACK or EXIT.
 */
export async function runHowToPlay(terminal, session) {
  for (;;) {
    const choice = await runMenu(terminal, HOW_TO_PLAY_MENU);
    if (typeof choice !== "object") {
      return choice === EXIT ? EXIT : BACK;
    }
    if ((await runFlowScreen(terminal, choice, session, TITLE)) === EXIT) {
      return EXIT;
    }
  }
}
