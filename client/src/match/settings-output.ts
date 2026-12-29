// The settings command: every block of the game that play-match would play,
// and whether the engine accepts them, without playing. The engine checks
// the settings and gives the sizes; this file only prints them.
import {
  FinalAnswerAction,
  GuessAction,
  isInvalid,
  setSizesOf,
  validateGameSettings,
} from "mystery-game-engine";

import type {
  GameSettings,
  MainActionKind,
  TimeLimits,
} from "mystery-game-engine";
import { matchGameOf } from "../shared/game/client-games.ts";
import { describeTime } from "../shared/command-line/time-presets.ts";
import { text } from "../shared/view/texts.ts";
import type { CommandContext } from "../program/commands.ts";
import type { CommandOptions } from "../shared/command-line/arguments.ts";

const ACTION_NAMES = new Map<MainActionKind, string>([
  [GuessAction, "settings.guess"],
  [FinalAnswerAction, "settings.finalAnswer"],
]);

/**
 * @example
 * showGameSettings({ ...defaultOptions(), position: 2 }, context);
 *
 * @returns 1 when the engine refuses the settings.
 */
export function showGameSettings(
  options: CommandOptions,
  { terminal }: CommandContext,
): number | undefined {
  const settings = matchGameOf(options);
  terminal.print(formatGameSettings(settings).join("\n"));
  const check = validateGameSettings(settings);
  if (isInvalid(check)) {
    terminal.print(text("play.cannotPlay", { reason: check.reason }));
    return 1;
  }
  terminal.print(text("settings.valid"));
  return undefined;
}

/**
 * One line per block.
 *
 * @example
 * formatGameSettings(matchGameOf(defaultOptions()))[0]; // "Players: 4, you and 3 bots"
 */
export function formatGameSettings(settings: GameSettings): readonly string[] {
  const sizes = setSizesOf(settings);
  return [
    text("settings.players", {
      players: sizes.playerCount,
      bots: settings.botCount,
    }),
    formatPosition(settings.chosenPositions),
    text("settings.globalItemSet", { size: sizes.globalSize }),
    text("settings.finalAnswerSet", { size: sizes.finalAnswerSetSize }),
    text("settings.playerSet", { size: sizes.playerSetSize }),
    formatMainActions(settings.mainActions),
    formatTimeLimits(settings.timeLimits),
    formatEnd(settings),
  ];
}

function formatPosition(
  chosenPositions: GameSettings["chosenPositions"],
): string {
  const position = chosenPositions?.[0] ?? text("settings.random");
  return text("settings.position", { position });
}

function formatMainActions(mainActions: readonly MainActionKind[]): string {
  const names = mainActions.map(nameOfAction);
  return text("settings.mainActions", { names: names.join(", ") });
}

/** @throws {Error} For an action the client does not know yet. */
function nameOfAction(kind: MainActionKind): string {
  const key = ACTION_NAMES.get(kind);
  if (key === undefined) {
    throw new Error(`no name for the action ${JSON.stringify(kind)}`);
  }
  return text(key);
}

function formatTimeLimits({ mainTurn, response }: TimeLimits): string {
  if (mainTurn === null && response === null) {
    return text("settings.noTimeLimits");
  }
  return text("settings.timeLimits", {
    mainTurn: describeTime(mainTurn ?? undefined),
    response: describeTime(response ?? undefined),
  });
}

function formatEnd({ mainTurnLimit, showSetsAtEnd }: GameSettings): string {
  const limit = mainTurnLimit ?? text("settings.noLimit");
  const shown = text(showSetsAtEnd ? "settings.yes" : "settings.no");
  return [
    text("settings.mainTurns", { limit }),
    text("settings.showSets", { shown }),
  ].join("\n");
}
