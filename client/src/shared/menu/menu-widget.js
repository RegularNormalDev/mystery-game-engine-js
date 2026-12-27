// Arrow-key screens: a list of choices, and a list of settings to change.
// Both only read keys and render lines; what a choice does is up to the caller.
import { text } from "../view/texts.js";

/** @typedef {import("../terminal/key-terminal.js").KeyTerminal} KeyTerminal */
/** @typedef {import("../terminal/key-reader.js").Key} Key */
/**
 * @typedef {object} MenuItem
 * @property {string} label
 * @property {unknown} value Returned when the item is chosen.
 * @property {string} [hint] One line about the item, shown while it is selected.
 */
/** @typedef {{ title: string, details?: string[], items: MenuItem[] }} Menu */
/**
 * @typedef {object} SettingField
 * @property {string} name Key in the values.
 * @property {string} label
 * @property {number} min
 * @property {boolean} [optional] Below the minimum the value is empty (undefined).
 * @property {string} [emptyLabel] What an empty value shows; "random" when left out.
 * @property {string} [hint] One line about the setting, shown while it is selected.
 * @property {boolean} [toggle] On or off: Left and Right switch it.
 * @property {Array<number | undefined>} [choices] The only values: Left and
 *   Right step through them, stopping at the ends; digits do nothing.
 * @property {(value: number | undefined) => string} [describe] The words
 *   for a value, instead of the number.
 * @property {(values: Record<string, number | boolean | undefined>) => Record<string, number | boolean | undefined>} [settle]
 *   Run after this setting changes, to keep the settings linked to it consistent.
 */
/**
 * @typedef {object} SettingsScreen
 * @property {string} title
 * @property {SettingField[]} fields
 * @property {MenuItem[]} actions Rows after the fields.
 * @property {Record<string, number | boolean | undefined>} values
 */
/** @typedef {{ row: number, typing: boolean, values: SettingsScreen["values"] }} SettingsState */

/** Returned when the user goes back one screen. */
export const BACK = Symbol("back");
/** Returned when the user leaves the program (Ctrl+C or end of input). */
export const EXIT = Symbol("exit");

const MENU_HINT = text("menu.hintMenu");
const SETTINGS_HINT = text("menu.hintSettings");
const MENU_LEAVES = new Map([
  ["escape", BACK],
  ["backspace", BACK],
  ["interrupt", EXIT],
]);
const SETTINGS_LEAVES = new Map([
  ["escape", BACK],
  ["interrupt", EXIT],
]);
const MOVES = { up: -1, down: 1 };
const CHANGES = { left: -1, right: 1 };
const MAX_DIGITS = 6;
const SELECTED = "> ";
const NOT_SELECTED = "  ";

/**
 * @example
 * renderMenu({ title: "Pick", items: [{ label: "A", value: 1 }] }, 0);
 * // ["Pick", "", "> A", "", "Up/Down: choose   Enter: select   Esc: back"]
 *
 * @param {Menu} menu
 * @param {number} selected Index of the selected item.
 * @returns {string[]}
 */
export function renderMenu(menu, selected) {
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

/**
 * The lines of the selected row's hint: none when it has no hint.
 *
 * @param {string | undefined} hint
 * @returns {string[]}
 */
function hintLines(hint) {
  return hint === undefined ? [] : ["", hint];
}

/**
 * Shows the menu until the user chooses an item or leaves.
 *
 * @example
 * const choice = await runMenu(terminal, menu); // item.value, BACK or EXIT
 *
 * @param {KeyTerminal} terminal
 * @param {Menu} menu
 * @returns {Promise<unknown>} The chosen item's value, BACK or EXIT.
 */
export async function runMenu(terminal, menu) {
  let selected = 0;
  for (;;) {
    terminal.render(renderMenu(menu, selected));
    const key = await terminal.readKey();
    if (key === "enter") {
      return menu.items[selected].value;
    }
    const leave = leaveFor(key, MENU_LEAVES);
    if (leave !== undefined) {
      return leave;
    }
    selected = moveWithin(selected, key, menu.items.length);
  }
}

/**
 * Holds the screen until the person has read it: Enter or Esc goes back to
 * the menu, Ctrl+C leaves the program.
 *
 * @example
 * await waitForEnter(terminal); // BACK or EXIT
 *
 * @param {KeyTerminal} terminal
 * @returns {Promise<symbol>} BACK or EXIT.
 */
export async function waitForEnter(terminal) {
  terminal.print(text("menu.pressEnter"));
  for (;;) {
    const key = await terminal.readKey();
    if (key === "enter") {
      return BACK;
    }
    const leave = leaveFor(key, MENU_LEAVES);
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
 *
 * @param {SettingField} field
 * @param {number | boolean | undefined} value
 * @returns {string}
 */
export function describeValue(field, value) {
  if (field.toggle) {
    return text(value ? "menu.on" : "menu.off");
  }
  if (field.describe) {
    return field.describe(value);
  }
  if (value === undefined) {
    return field.emptyLabel ?? text("menu.random");
  }
  return String(value);
}

/**
 * @example
 * renderSettings(screen, { row: 0, typing: false, values: { players: 4 } });
 *
 * @param {SettingsScreen} screen
 * @param {SettingsState} state
 * @returns {string[]}
 */
export function renderSettings(screen, state) {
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

/**
 * @param {SettingsScreen} screen
 * @param {{ row: number, typing: boolean, values: SettingsScreen["values"] }} state
 * @returns {string[]} One row per setting, the values lined up.
 */
function settingRows(screen, state) {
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

/**
 * Shows the settings until the user picks an action or leaves. The values it
 * was given are not changed; the new ones come back in the result.
 *
 * @example
 * const { outcome, values } = await runSettings(terminal, screen);
 *
 * @param {KeyTerminal} terminal
 * @param {SettingsScreen} screen
 * @returns {Promise<{ outcome: unknown, values: SettingsScreen["values"] }>}
 *   The chosen action's value, BACK or EXIT, and the values as edited.
 */
export async function runSettings(terminal, screen) {
  const rows = [
    ...screen.fields.map((field) => ({ field })),
    ...screen.actions.map((action) => ({ action })),
  ];
  let state = { row: 0, typing: false, values: { ...screen.values } };
  for (;;) {
    terminal.render(renderSettings(screen, state));
    const key = await terminal.readKey();
    const row = rows[state.row];
    if (key === "enter" && row.action) {
      return { outcome: row.action.value, values: state.values };
    }
    const leave = leaveFor(key, SETTINGS_LEAVES);
    if (leave !== undefined) {
      return { outcome: leave, values: state.values };
    }
    state = nextState(state, key === "enter" ? "down" : key, rows);
  }
}

/**
 * @param {Key | null} key
 * @param {Map<string, symbol>} leaves
 * @returns {symbol | undefined} Where the key leads, undefined when it stays.
 */
function leaveFor(key, leaves) {
  return key === null ? EXIT : leaves.get(key);
}

/**
 * @param {number} selected
 * @param {Key} key
 * @param {number} count
 * @returns {number} The next index, wrapping at both ends.
 */
function moveWithin(selected, key, count) {
  const step = Object.hasOwn(MOVES, key) ? MOVES[key] : 0;
  return (selected + step + count) % count;
}

/**
 * @param {SettingField} field
 * @param {number | undefined} value
 * @param {boolean} selected
 * @returns {string}
 */
function showValue(field, value, selected) {
  const shown = describeValue(field, value);
  return selected ? `< ${shown} >` : shown;
}

/**
 * @param {SettingsState} state
 * @param {Key} key
 * @param {{ field?: SettingField }[]} rows
 * @returns {SettingsState}
 */
function nextState(state, key, rows) {
  if (Object.hasOwn(MOVES, key)) {
    return {
      ...state,
      row: moveWithin(state.row, key, rows.length),
      typing: false,
    };
  }
  const { field } = rows[state.row];
  if (!field) {
    return state;
  }
  return editorOf(field)(state, field, key);
}

/**
 * @param {SettingField} field
 * @returns {(state: SettingsState, field: SettingField, key: Key) => SettingsState}
 */
function editorOf(field) {
  if (field.toggle) {
    return switchToggle;
  }
  return field.choices ? stepChoice : editField;
}

/**
 * @param {SettingsState} state
 * @param {SettingField} field
 * @param {Key} key
 * @returns {SettingsState}
 */
function stepChoice(state, field, key) {
  if (!Object.hasOwn(CHANGES, key)) {
    return state;
  }
  const { choices } = field;
  const at = Math.max(0, choices.indexOf(state.values[field.name]));
  const next = Math.min(choices.length - 1, Math.max(0, at + CHANGES[key]));
  return withValue(state, field, choices[next], false);
}

/**
 * @param {SettingsState} state
 * @param {SettingField} field
 * @param {Key} key
 * @returns {SettingsState}
 */
function switchToggle(state, field, key) {
  if (!Object.hasOwn(CHANGES, key)) {
    return state;
  }
  return withValue(state, field, !state.values[field.name], false);
}

/**
 * @param {SettingsState} state
 * @param {SettingField} field
 * @param {Key} key
 * @returns {SettingsState}
 */
function editField(state, field, key) {
  const value = state.values[field.name];
  if (Object.hasOwn(CHANGES, key)) {
    return withValue(
      state,
      field,
      stepValue(field, value, CHANGES[key]),
      false,
    );
  }
  if (key === "backspace") {
    return withValue(state, field, dropDigit(field, value), true);
  }
  if (/^\d$/.test(key)) {
    return withValue(state, field, addDigit(state, value, key), true);
  }
  return state;
}

/**
 * @param {SettingsState} state
 * @param {SettingField} field
 * @param {number | boolean | undefined} value
 * @param {boolean} typing
 * @returns {SettingsState}
 */
function withValue(state, field, value, typing) {
  const values = { ...state.values, [field.name]: value };
  return { ...state, typing, values: field.settle?.(values) ?? values };
}

/**
 * @param {SettingField} field
 * @param {number | undefined} value
 * @param {number} delta
 * @returns {number | undefined}
 */
function stepValue(field, value, delta) {
  const next = (value ?? field.min - 1) + delta;
  if (next >= field.min) {
    return next;
  }
  return field.optional ? undefined : field.min;
}

/**
 * @param {SettingField} field
 * @param {number | undefined} value
 * @returns {number | undefined}
 */
function dropDigit(field, value) {
  const rest = String(value ?? "").slice(0, -1);
  if (rest === "") {
    return field.optional ? undefined : field.min;
  }
  return Number(rest);
}

/**
 * The first digit after moving or stepping replaces the value; the next ones
 * are appended to it.
 *
 * @param {SettingsState} state
 * @param {number | undefined} value
 * @param {string} digit
 * @returns {number | undefined}
 */
function addDigit(state, value, digit) {
  const kept = state.typing ? String(value ?? "") : "";
  return kept.length >= MAX_DIGITS ? value : Number(kept + digit);
}
