// Arrow-key screens: a list of choices, and a list of settings to change.
// Both only read keys and render lines; what a choice does is up to the caller.
import { ownValue } from "../command-line/own-value.ts";
import { entryAt } from "../entry-at.ts";
import { text } from "../view/texts.ts";
import type { Key } from "../terminal/key-reader.ts";
import type { KeyTerminal } from "../terminal/key-terminal.ts";

/** Returned when the user goes back one screen. */
export const BACK = Symbol("back");
/** Returned when the user leaves the program (Ctrl+C or end of input). */
export const EXIT = Symbol("exit");
/** How a user leaves a screen without choosing an item of it. */
export type Leave = typeof BACK | typeof EXIT;

export type MenuItem<Value> = {
  readonly label: string;
  /** Returned when the item is chosen. */
  readonly value: Value;
  /** One line about the item, shown while it is selected. */
  readonly hint?: string;
};

export type Menu<Value> = {
  readonly title: string;
  readonly details?: readonly string[];
  readonly items: readonly MenuItem<Value>[];
};

/** Undefined is an empty number. */
export type SettingValue = number | boolean | undefined;
export type SettingValues = Readonly<Record<string, SettingValue>>;

/** What every setting has. */
type BaseField<Name extends string> = {
  /** Key in the values. */
  readonly name: Name;
  readonly label: string;
  readonly min: number;
  /** One line about the setting, shown while it is selected. */
  readonly hint?: string;
  /** Run after this setting changes, to keep the settings linked to it consistent. */
  readonly settle?: (values: SettingValues) => SettingValues;
};

/** On or off: Left and Right switch it. */
export type ToggleField<Name extends string = string> = BaseField<Name> & {
  readonly toggle: true;
};

export type NumberField<Name extends string = string> = BaseField<Name> & {
  readonly toggle?: false;
  /** Below the minimum the value is empty (undefined). */
  readonly optional?: boolean;
  /** What an empty value shows; "random" when left out. */
  readonly emptyLabel?: string;
  /**
   * The only values: Left and Right step through them, stopping at the ends;
   * digits do nothing.
   */
  readonly choices?: readonly (number | undefined)[];
  /** The words for a value, instead of the number. */
  readonly describe?: (value: number | undefined) => string;
};

export type SettingField<Name extends string = string> =
  ToggleField<Name> | NumberField<Name>;

export type SettingsScreen<Value> = {
  readonly title: string;
  readonly fields: readonly SettingField[];
  /** Rows after the fields. */
  readonly actions: readonly MenuItem<Value>[];
  readonly values: SettingValues;
};

export type SettingsState = {
  readonly row: number;
  readonly typing: boolean;
  readonly values: SettingValues;
};

/** One row of a settings screen. */
type SettingsRow<Value> =
  { readonly field: SettingField } | { readonly action: MenuItem<Value> };

const MENU_HINT = text("menu.hintMenu");
const SETTINGS_HINT = text("menu.hintSettings");
const MENU_LEAVES = new Map<string, Leave>([
  ["escape", BACK],
  ["backspace", BACK],
  ["interrupt", EXIT],
]);
const SETTINGS_LEAVES = new Map<string, Leave>([
  ["escape", BACK],
  ["interrupt", EXIT],
]);
const MOVES: Readonly<Record<string, number>> = { up: -1, down: 1 };
const CHANGES: Readonly<Record<string, number>> = { left: -1, right: 1 };
const MAX_DIGITS = 6;
const SELECTED = "> ";
const NOT_SELECTED = "  ";

/**
 * @example
 * renderMenu({ title: "Pick", items: [{ label: "A", value: 1 }] }, 0);
 * // ["Pick", "", "> A", "", "Up/Down: choose   Enter: select   Esc: back"]
 *
 * @param selected Index of the selected item.
 */
export function renderMenu(
  menu: Menu<unknown>,
  selected: number,
): readonly string[] {
  const items = menu.items.map(
    (item, index) =>
      `${index === selected ? SELECTED : NOT_SELECTED}${item.label}`,
  );
  const details = menu.details === undefined ? [] : ["", ...menu.details];
  return [
    menu.title,
    ...details,
    "",
    ...items,
    ...hintLines(menu.items[selected]?.hint),
    "",
    MENU_HINT,
  ];
}

/** The lines of the selected row's hint: none when it has no hint. */
function hintLines(hint: string | undefined): readonly string[] {
  return hint === undefined ? [] : ["", hint];
}

/**
 * Shows the menu until the user chooses an item or leaves.
 *
 * @example
 * const choice = await runMenu(terminal, menu); // item.value, BACK or EXIT
 *
 * @returns The chosen item's value, BACK or EXIT.
 */
export async function runMenu<Value>(
  terminal: KeyTerminal,
  menu: Menu<Value>,
): Promise<Value | Leave> {
  let selected = 0;
  for (;;) {
    terminal.render(renderMenu(menu, selected));
    const key = await nextKey(terminal);
    if (key === "enter") {
      return entryAt(menu.items, selected).value;
    }
    const leave = MENU_LEAVES.get(key);
    if (leave !== undefined) {
      return leave;
    }
    selected = moveWithin(selected, key, menu.items.length);
  }
}

/**
 * Holds the screen until the user has read it: Enter or Esc goes back to
 * the menu, Ctrl+C leaves the program.
 *
 * @example
 * await waitForEnter(terminal); // BACK or EXIT
 *
 * @returns BACK or EXIT.
 */
export async function waitForEnter(terminal: KeyTerminal): Promise<Leave> {
  terminal.print(text("menu.pressEnter"));
  for (;;) {
    const key = await nextKey(terminal);
    if (key === "enter") {
      return BACK;
    }
    const leave = MENU_LEAVES.get(key);
    if (leave !== undefined) {
      return leave;
    }
  }
}

/**
 * The words for a setting's value.
 *
 * @example
 * describeValue({ name: "debug", label: "Debug", min: 0, toggle: true }, false); // "off"
 */
export function describeValue(
  field: SettingField,
  value: SettingValue,
): string {
  if (field.toggle) {
    return text(value ? "menu.on" : "menu.off");
  }
  if (field.describe) {
    return field.describe(numberOf(value));
  }
  if (value === undefined) {
    return field.emptyLabel ?? text("menu.random");
  }
  return String(value);
}

/**
 * @example
 * renderSettings(screen, { row: 0, typing: false, values: { players: 4 } });
 */
export function renderSettings(
  screen: SettingsScreen<unknown>,
  state: SettingsState,
): readonly string[] {
  // A blank line before each action: they stand apart from the settings.
  const actions = screen.actions.flatMap((action, index) => {
    const marker =
      screen.fields.length + index === state.row ? SELECTED : NOT_SELECTED;
    return ["", `${marker}${action.label}`];
  });
  return [
    screen.title,
    "",
    ...settingRows(screen, state),
    ...actions,
    ...hintLines(screen.fields[state.row]?.hint),
    "",
    SETTINGS_HINT,
  ];
}

/** @returns One row per setting, the values lined up. */
function settingRows(
  screen: SettingsScreen<unknown>,
  state: SettingsState,
): readonly string[] {
  const width = Math.max(...screen.fields.map((field) => field.label.length));
  return screen.fields.map((field, index) => {
    const marker = index === state.row ? SELECTED : NOT_SELECTED;
    const value = showValue(
      field,
      state.values[field.name],
      index === state.row,
    );
    return `${marker}${field.label.padEnd(width + 2)}${value}`;
  });
}

export type EditedSettings<Value> = {
  /** The chosen action's value, BACK or EXIT. */
  readonly outcome: Value | Leave;
  readonly values: SettingValues;
};

/**
 * Shows the settings until the user picks an action or leaves. The values it
 * was given are not changed; the new ones come back in the result.
 *
 * @example
 * const { outcome, values } = await runSettings(terminal, screen);
 */
export async function runSettings<Value>(
  terminal: KeyTerminal,
  screen: SettingsScreen<Value>,
): Promise<EditedSettings<Value>> {
  const rows = rowsOf(screen);
  let state = firstState(screen);
  for (;;) {
    terminal.render(renderSettings(screen, state));
    const key = await nextKey(terminal);
    const outcome = outcomeOf(entryAt(rows, state.row), key);
    if (outcome !== undefined) {
      return { outcome, values: state.values };
    }
    state = nextState(state, key === "enter" ? "down" : key, rows);
  }
}

function rowsOf<Value>(
  screen: SettingsScreen<Value>,
): readonly SettingsRow<Value>[] {
  return [
    ...screen.fields.map((field) => ({ field })),
    ...screen.actions.map((action) => ({ action })),
  ];
}

function firstState({ values }: SettingsScreen<unknown>): SettingsState {
  return { row: 0, typing: false, values };
}

/** @returns Undefined while the user stays on the screen. */
function outcomeOf<Value>(
  row: SettingsRow<Value>,
  key: Key,
): Value | Leave | undefined {
  return key === "enter" && "action" in row
    ? row.action.value
    : SETTINGS_LEAVES.get(key);
}

/** The end of input leaves the program, as Ctrl+C does. */
async function nextKey(terminal: KeyTerminal): Promise<Key> {
  return (await terminal.readKey()) ?? "interrupt";
}

/** @returns The next index, wrapping at both ends. */
function moveWithin(selected: number, key: Key, count: number): number {
  const step = ownValue(MOVES, key) ?? 0;
  return (selected + step + count) % count;
}

function showValue(
  field: SettingField,
  value: SettingValue,
  selected: boolean,
): string {
  const shown = describeValue(field, value);
  return selected ? `< ${shown} >` : shown;
}

function nextState(
  state: SettingsState,
  key: Key,
  rows: readonly SettingsRow<unknown>[],
): SettingsState {
  if (Object.hasOwn(MOVES, key)) {
    return {
      ...state,
      row: moveWithin(state.row, key, rows.length),
      typing: false,
    };
  }
  const row = entryAt(rows, state.row);
  return "field" in row ? editValue(state, row.field, key) : state;
}

function editValue(
  state: SettingsState,
  field: SettingField,
  key: Key,
): SettingsState {
  if (field.toggle) {
    return switchToggle(state, field, key);
  }
  return field.choices === undefined
    ? editNumber(state, field, key)
    : stepChoice(state, field, field.choices, key);
}

function stepChoice(
  state: SettingsState,
  field: NumberField,
  choices: readonly (number | undefined)[],
  key: Key,
): SettingsState {
  const step = ownValue(CHANGES, key);
  if (step === undefined) {
    return state;
  }
  const chosen = numberOf(state.values[field.name]);
  const at = Math.max(0, choices.indexOf(chosen));
  const next = Math.min(choices.length - 1, Math.max(0, at + step));
  return withValue(state, field, choices[next], false);
}

function switchToggle(
  state: SettingsState,
  field: ToggleField,
  key: Key,
): SettingsState {
  if (!Object.hasOwn(CHANGES, key)) {
    return state;
  }
  return withValue(state, field, !state.values[field.name], false);
}

function editNumber(
  state: SettingsState,
  field: NumberField,
  key: Key,
): SettingsState {
  const value = numberOf(state.values[field.name]);
  const step = ownValue(CHANGES, key);
  if (step !== undefined) {
    return withValue(state, field, stepValue(field, value, step), false);
  }
  if (key === "backspace") {
    return withValue(state, field, dropDigit(field, value), true);
  }
  if (/^\d$/.test(key)) {
    return withValue(state, field, addDigit(state, value, key), true);
  }
  return state;
}

/** The value of a number setting: undefined when it is empty. */
function numberOf(value: SettingValue): number | undefined {
  return typeof value === "number" ? value : undefined;
}

function withValue(
  state: SettingsState,
  field: SettingField,
  value: SettingValue,
  typing: boolean,
): SettingsState {
  const values = { ...state.values, [field.name]: value };
  return { ...state, typing, values: field.settle?.(values) ?? values };
}

function stepValue(
  field: NumberField,
  value: number | undefined,
  delta: number,
): number | undefined {
  const next = (value ?? field.min - 1) + delta;
  if (next >= field.min) {
    return next;
  }
  return field.optional ? undefined : field.min;
}

function dropDigit(
  field: NumberField,
  value: number | undefined,
): number | undefined {
  const rest = String(value ?? "").slice(0, -1);
  if (rest === "") {
    return field.optional ? undefined : field.min;
  }
  return Number(rest);
}

/**
 * The first digit after moving or stepping replaces the value; the next ones
 * are appended to it.
 */
function addDigit(
  state: SettingsState,
  value: number | undefined,
  digit: string,
): number | undefined {
  const kept = state.typing ? String(value ?? "") : "";
  return kept.length >= MAX_DIGITS ? value : Number(kept + digit);
}
