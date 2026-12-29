// The screen of one flow in the menu: Play with the current settings, change
// the settings, or go back. Each flow supplies only data (see FlowScreen).
import { defaultOptions } from "../command-line/arguments.ts";
import {
  BACK,
  EXIT,
  waitForEnter,
  describeValue,
  runMenu,
  runSettings,
} from "./menu-widget.ts";
import { randomSeed } from "../game/seed.ts";
import { TIME_PRESETS, describeTime } from "../command-line/time-presets.ts";
import { text } from "../view/texts.ts";
import type { CommandContext } from "../../program/commands.ts";
import type { CommandOptions, SizeOptions } from "../command-line/arguments.ts";
import type { KeyTerminal } from "../terminal/key-terminal.ts";
import type {
  Leave,
  Menu,
  NumberField,
  SettingField,
  SettingValues,
  SettingsScreen,
  ToggleField,
} from "./menu-widget.ts";

/** The options of a command that a flow can offer as a setting. */
export type FlowOption =
  | keyof SizeOptions<number>
  | "seed"
  | "position"
  | "turn-time"
  | "response-time"
  | "debug";

/** What a flow tells the menu. */
export type FlowScreen = {
  /** Name of the command that plays it, such as play-final-answer. */
  readonly command: string;
  readonly title: string;
  /** Names are option names of the command line. */
  readonly fields: readonly SettingField<FlowOption>[];
  /** What the flow is, shown above its settings. */
  readonly about?: readonly string[];
  readonly play: (
    options: CommandOptions,
    context: CommandContext,
  ) => Promise<void> | void;
};

export type Session = {
  readonly makeContext: (
    seed: number,
    terminal: KeyTerminal,
    debug: boolean,
  ) => CommandContext;
};

/** Fields every flow has. Each hint says what the setting changes. */
export const GLOBAL_FIELD: NumberField<FlowOption> = {
  name: "global",
  label: text("vocabulary.globalItemSet"),
  min: 0,
  hint: text("settingHints.global"),
};
export const PLAYERS_FIELD: NumberField<FlowOption> = {
  name: "players",
  label: text("vocabulary.players"),
  min: 0,
  hint: text("settingHints.players"),
};
export const FINAL_ANSWER_SET_FIELD: NumberField<FlowOption> = {
  name: "final-answer-set",
  label: text("vocabulary.finalAnswerSet"),
  min: 0,
  hint: text("settingHints.finalAnswerSet"),
};
export const PLAYER_SET_FIELD: NumberField<FlowOption> = {
  name: "player-set",
  label: text("vocabulary.playerSet"),
  min: 0,
  hint: text("settingHints.playerSet"),
};
export const SEED_FIELD: NumberField<FlowOption> = {
  name: "seed",
  label: text("vocabulary.seed"),
  min: 1,
  optional: true,
  hint: text("settingHints.seed"),
};

/** The blocks of a whole game: an empty one is left to the engine. */
export const POSITION_FIELD: NumberField<FlowOption> = {
  name: "position",
  label: text("menu.position"),
  min: 1,
  optional: true,
  hint: text("settingHints.position"),
};
/**
 * The Turn time and the Response time, picked from the presets. The turn
 * is never shorter than the response: changing one pushes the other.
 */
export const TIME_FIELDS: readonly NumberField<FlowOption>[] = [
  {
    name: "turn-time",
    label: text("menu.turnTime"),
    hint: text("settingHints.turnTime"),
    settle: keepTurnAtLeastResponse("response-time"),
    ...timeChoices(),
  },
  {
    name: "response-time",
    label: text("menu.responseTime"),
    hint: text("settingHints.responseTime"),
    settle: keepTurnAtLeastResponse("turn-time"),
    ...timeChoices(),
  },
];

/** The presets, as the only values of a time setting. */
function timeChoices(): Pick<NumberField, "min" | "choices" | "describe"> {
  return {
    min: 0,
    choices: TIME_PRESETS.map(({ seconds }) => seconds),
    describe: describeTime,
  };
}

/**
 * When the response is longer than the turn, the setting that did not move
 * takes the value of the one that did. Off is no limit, for both: a limited
 * turn pulls an Off response down to it, and an Off response pushes the turn
 * to Off.
 */
function keepTurnAtLeastResponse(
  follower: "turn-time" | "response-time",
): (values: SettingValues) => SettingValues {
  const leader = follower === "turn-time" ? "response-time" : "turn-time";
  return (values) => {
    const response = values["response-time"] ?? Infinity;
    const turn = values["turn-time"] ?? Infinity;
    if (turn >= response) {
      return values;
    }
    return { ...values, [follower]: values[leader] };
  };
}

export const DEBUG_FIELD: ToggleField<FlowOption> = {
  name: "debug",
  label: text("menu.debug"),
  min: 0,
  toggle: true,
  hint: text("settingHints.debug"),
};

/** What the user picks on the screen of a flow; "stay" shows it again. */
type FlowChoice = "play" | "settings" | "stay";

const SEED_LIMIT = 999999;

/**
 * Runs the flow's screen until the user goes back or exits.
 *
 * @example
 * await runFlowScreen(terminal, FINAL_ANSWER_SCREEN, session); // BACK or EXIT
 *
 * @param from The title of the screen Back returns to.
 * @returns BACK or EXIT.
 */
export async function runFlowScreen(
  terminal: KeyTerminal,
  flow: FlowScreen,
  session: Session,
  from?: string,
): Promise<Leave> {
  let values = startingValues(flow);
  for (;;) {
    let choice = await runMenu(terminal, flowMenu(flow, values, from));
    if (choice === "settings") {
      ({ values, choice } = await editSettings(terminal, flow, values));
    }
    if (choice === "play") {
      choice = (await playFlow(terminal, flow, values, session)) ?? "stay";
    }
    if (typeof choice === "symbol") {
      return choice;
    }
  }
}

/**
 * @returns Back from the settings returns to the flow menu, so it is no choice at all.
 */
async function editSettings(
  terminal: KeyTerminal,
  flow: FlowScreen,
  values: SettingValues,
): Promise<{
  readonly values: SettingValues;
  readonly choice: FlowChoice | Leave;
}> {
  const edited = await runSettings(terminal, settingsScreen(flow, values));
  const choice = edited.outcome === BACK ? "stay" : edited.outcome;
  return { values: edited.values, choice };
}

/**
 * The command line that repeats a game, for a bug report or an
 * automated test. An empty option is left out: the command leaves it empty too.
 *
 * @example
 * formatRepeatCommand("play-final-answer", ["global", "players"], { global: 10, players: 4, seed: 7 });
 * // "mystery play-final-answer --global 10 --players 4 --seed 7"
 *
 * @param names Option names, in the order to show.
 */
export function formatRepeatCommand(
  command: string,
  names: readonly string[],
  options: Record<string, unknown>,
): string {
  const flags = names
    .filter((name) => options[name] !== undefined)
    .map((name) => `--${name} ${options[name]}`);
  return ["mystery", command, ...flags].join(" ");
}

function startingValues(flow: FlowScreen): SettingValues {
  const defaults = defaultOptions();
  return Object.fromEntries(
    flow.fields.map(({ name }) => [name, defaults[name]]),
  );
}

function flowMenu(
  flow: FlowScreen,
  values: SettingValues,
  from: string | undefined,
): Menu<FlowChoice | Leave> {
  const about = flow.about === undefined ? [] : [...flow.about, ""];
  const back =
    from === undefined
      ? text("menu.backToMain")
      : text("menu.backTo", { title: from });
  return {
    title: flow.title,
    details: [...about, summarize(flow, values)],
    items: [
      { label: text("menu.play"), value: "play" },
      { label: text("menu.settings"), value: "settings" },
      { label: back, value: BACK },
    ],
  };
}

function summarize(flow: FlowScreen, values: SettingValues): string {
  return flow.fields
    .map(
      (field) => `${field.label} ${describeValue(field, values[field.name])}`,
    )
    .join(" · ");
}

function settingsScreen(
  flow: FlowScreen,
  values: SettingValues,
): SettingsScreen<FlowChoice | Leave> {
  return {
    title: text("menu.settingsTitle", { title: flow.title }),
    fields: flow.fields,
    actions: [
      { label: text("menu.playWithSettings"), value: "play" },
      { label: text("menu.backTo", { title: flow.title }), value: BACK },
    ],
    values,
  };
}

/**
 * Plays one game. With no seed set, one is drawn so it can be
 * repeated. Then it waits, so the user can read the end, before the menu
 * comes back.
 *
 * @returns EXIT on Ctrl+C; null when the flow
 *   screen comes back.
 */
async function playFlow(
  terminal: KeyTerminal,
  flow: FlowScreen,
  values: SettingValues,
  session: Session,
): Promise<typeof EXIT | null> {
  const options = optionsOf(values);
  const { seed, debug } = options;
  terminal.print("");
  await flow.play(options, session.makeContext(seed, terminal, debug));
  terminal.print("");
  terminal.print(text("menu.repeat", { command: repeatOf(flow, options) }));
  terminal.print("");
  const after = await waitForEnter(terminal);
  terminal.print("");
  return after === EXIT ? EXIT : null;
}

/** The options of the command, with the settings that the screen offers. */
function optionsOf(
  values: SettingValues,
): CommandOptions & { readonly seed: number } {
  return {
    ...defaultOptions(),
    ...sizesIn(values),
    position: numberIn(values, "position"),
    "turn-time": numberIn(values, "turn-time"),
    "response-time": numberIn(values, "response-time"),
    seed: numberIn(values, "seed") ?? randomSeed(SEED_LIMIT),
    debug: values.debug === true,
  };
}

/** A size that the screen does not offer keeps its default. */
function sizesIn(values: SettingValues): SizeOptions<number> {
  const defaults = defaultOptions();
  const sizeIn = (name: keyof SizeOptions<number>) =>
    numberIn(values, name) ?? defaults[name];
  return {
    global: sizeIn("global"),
    "final-answer-set": sizeIn("final-answer-set"),
    players: sizeIn("players"),
    "player-set": sizeIn("player-set"),
  };
}

function numberIn(values: SettingValues, name: FlowOption): number | undefined {
  const value = values[name];
  return typeof value === "number" ? value : undefined;
}

/** The seed goes last, then the debug flag, which takes no value. */
function repeatOf(flow: FlowScreen, options: CommandOptions): string {
  const sizes = flow.fields
    .filter(({ name, toggle }) => !toggle && name !== "seed")
    .map(({ name }) => name);
  const command = formatRepeatCommand(
    flow.command,
    [...sizes, "seed"],
    options,
  );
  return options.debug ? `${command} --debug` : command;
}
