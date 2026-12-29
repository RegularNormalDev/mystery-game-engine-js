// How to play: a short overview of the game, then one practice per action.
// Each practice is the flow screen that also plays from the command line;
// this file only says what each action is.
import { FINAL_ANSWER_SCREEN } from "../final-answer/final-answer-screen.ts";
import { GUESS_SCREEN } from "../guess/guess-screen.ts";
import { GUESSING_RESPONSE_SCREEN } from "../guessing-response/guessing-response-screen.ts";
import { runFlowScreen } from "../shared/menu/flow-screen.ts";
import { BACK, EXIT, runMenu } from "../shared/menu/menu-widget.ts";
import { text } from "../shared/view/texts.ts";
import type { Leave, Menu } from "../shared/menu/menu-widget.ts";
import type { FlowScreen, Session } from "../shared/menu/flow-screen.ts";
import type { KeyTerminal } from "../shared/terminal/key-terminal.ts";

const TITLE = text("howToPlay.title");

const HOW_TO_PLAY_MENU: Menu<FlowScreen | Leave> = {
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
 */
export async function runHowToPlay(
  terminal: KeyTerminal,
  session: Session,
): Promise<Leave> {
  for (;;) {
    const choice = await runMenu(terminal, HOW_TO_PLAY_MENU);
    if (typeof choice === "symbol") {
      return choice;
    }
    if ((await runFlowScreen(terminal, choice, session, TITLE)) === EXIT) {
      return EXIT;
    }
  }
}
