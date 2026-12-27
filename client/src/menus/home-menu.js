// The menu a person sees first: what this client is, then the complete game,
// How to play (one practice per action), Settings (the animation speed) and
// the command line. Everything it plays is a command that also runs on its own.
import { runDisplaySettings } from "./display-settings.js";
import { runHowToPlay } from "./how-to-play-menu.js";
import { MATCH_SCREEN } from "../match/match-screen.js";
import { runFlowScreen } from "../shared/menu/flow-screen.js";
import { BACK, EXIT, runMenu } from "../shared/menu/menu-widget.js";
import { text } from "../shared/view/texts.js";

/** @typedef {import("../shared/terminal/key-terminal.js").KeyTerminal} KeyTerminal */
/**
 * @typedef {object} MenuSession
 * @property {import("../shared/menu/flow-screen.js").Session["makeContext"]} makeContext
 * @property {() => Promise<"exit" | "back">} runTypedShell Opens the typed command line.
 * @property {ReturnType<typeof import("../shared/view/animation.js").createAnimationSetting>} animation
 *   The speed the home Settings change, for the whole run.
 */

const HOME_MENU = {
  title: text("menu.homeTitle"),
  items: [
    { label: text("menu.playGame"), value: MATCH_SCREEN },
    { label: text("howToPlay.title"), value: "howToPlay" },
    { label: text("menu.settings"), value: "settings" },
    { label: text("menu.commandLine"), value: "shell" },
    { label: text("menu.exit"), value: "exit" },
  ],
};

/**
 * Shows the intro and the home menu until the user exits.
 *
 * @example
 * await runMenuSession(createKeyTerminal(process.stdin, process.stdout), session);
 *
 * @param {KeyTerminal} terminal
 * @param {MenuSession} session
 * @returns {Promise<void>}
 */
export async function runMenuSession(terminal, session) {
  await typeIntro(terminal, session.animation.current());
  for (;;) {
    const choice = await runMenu(terminal, HOME_MENU);
    if (!(await openChoice(terminal, choice, session))) {
      return;
    }
  }
}

/**
 * @param {KeyTerminal} terminal
 * @param {unknown} choice An item of the home menu, or BACK or EXIT.
 * @param {MenuSession} session
 * @returns {Promise<boolean>} True to show the home menu again.
 */
async function openChoice(terminal, choice, session) {
  if (choice === "shell") {
    return (await session.runTypedShell()) === "back";
  }
  if (choice === "howToPlay") {
    return (await runHowToPlay(terminal, session)) !== EXIT;
  }
  if (choice === "settings") {
    return (await runDisplaySettings(terminal, session.animation)) !== EXIT;
  }
  if (typeof choice !== "object") {
    return false;
  }
  return (await runFlowScreen(terminal, choice, session)) === BACK;
}

/**
 * The intro, typed out at the speed of the animation; at once when it is off.
 *
 * @param {KeyTerminal} terminal
 * @param {import("../shared/view/animation.js").Animation} animation
 */
async function typeIntro(terminal, animation) {
  for (const line of text("menu.intro").split("\n")) {
    await animation.typeLine(terminal, line);
  }
}
