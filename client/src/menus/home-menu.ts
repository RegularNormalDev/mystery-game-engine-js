// The menu a user sees first: what this client is, then the complete game,
// How to play (one practice per action), Settings (the animation speed) and
// the command line. Everything it plays is a command that also runs on its own.
import { runFlowScreen } from "../shared/menu/flow-screen.ts";
import type { FlowScreen, Session } from "../shared/menu/flow-screen.ts";
import { runDisplaySettings } from "./display-settings.ts";
import { runHowToPlay } from "./how-to-play-menu.ts";
import { MATCH_SCREEN } from "../match/match-screen.ts";
import { BACK, EXIT, runMenu } from "../shared/menu/menu-widget.ts";
import { text } from "../shared/view/texts.ts";
import type { Leave, Menu } from "../shared/menu/menu-widget.ts";
import type { KeyTerminal } from "../shared/terminal/key-terminal.ts";
import type { Animation, AnimationSetting } from "../shared/view/animation.ts";

export type MenuSession = {
  readonly makeContext: Session["makeContext"];
  /** Opens the typed command line. */
  readonly runTypedShell: () => Promise<"exit" | "back">;
  /** The speed the home Settings change, for the whole run. */
  readonly animation: AnimationSetting;
};

/** A flow to play, or what else the home menu opens. */
type HomeChoice = FlowScreen | "howToPlay" | "settings" | "shell" | "exit";

const HOME_MENU: Menu<HomeChoice> = {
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
 */
export async function runMenuSession(
  terminal: KeyTerminal,
  session: MenuSession,
): Promise<void> {
  await typeIntro(terminal, session.animation.current());
  for (;;) {
    const choice = await runMenu(terminal, HOME_MENU);
    if (!(await openChoice(terminal, choice, session))) {
      return;
    }
  }
}

/** @returns True to show the home menu again. */
async function openChoice(
  terminal: KeyTerminal,
  choice: HomeChoice | Leave,
  session: MenuSession,
): Promise<boolean> {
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

/** The intro, typed out at the speed of the animation; at once when it is off. */
async function typeIntro(
  terminal: KeyTerminal,
  animation: Animation,
): Promise<void> {
  for (const line of text("menu.intro").split("\n")) {
    await animation.typeLine(terminal, line);
  }
}
