// Every sentence the client shows is in texts.en.json, so the wording and the
// vocabulary can be read and reviewed in one place. Code asks for a text by
// its key, such as text("menu.exit"), and fills the {names} in it.
import { readFileSync } from "node:fs";

/** One text (a list is several lines), or a group of them. */
type TextNode = string | readonly string[] | TextGroup;
export type TextGroup = { readonly [name: string]: TextNode };

const TEXTS: TextGroup = JSON.parse(
  readFileSync(new URL("./texts.en.json", import.meta.url), "utf8"),
);
const PLACEHOLDER = /\{([A-Za-z][\w.]*)\}/g;
const TERM_PREFIX = "vocabulary.";

/**
 * @example
 * text("finalAnswer.winner", { position: 2 }); // "Winner: player 2"
 *
 * @param key Dotted path in texts.en.json.
 * @param values For the {names} in the text.
 * @throws {Error} When the key is unknown or a value is missing.
 */
export function text(
  key: string,
  values: Record<string, unknown> = {},
): string {
  const raw = rawText(key);
  const sentence = typeof raw === "string" ? raw : raw.join("\n");
  return sentence.replace(PLACEHOLDER, (_match, name: string) =>
    placeholderValue(key, name, values),
  );
}

/**
 * @example
 * rawText("help"); // ["Commands:", "  play-final-answer ...", ...]
 *
 * @returns The text as written in the file.
 * @throws {Error} When the key is unknown or names a group.
 */
export function rawText(key: string): string | readonly string[] {
  const found = key
    .split(".")
    .reduce<TextNode | undefined>(
      (group, part) => (isGroup(group) ? group[part] : undefined),
      TEXTS,
    );
  if (found === undefined) {
    throw new Error(`no text "${key}"`);
  }
  if (isGroup(found)) {
    throw new Error(`"${key}" is a group, not a text`);
  }
  return found;
}

/**
 * @example
 * allTextKeys(); // ["vocabulary.globalItemSet", "menu.exit", ...]
 *
 * @returns The key of every text in the file.
 */
export function allTextKeys(): readonly string[] {
  return keysOf(TEXTS, "");
}

function isGroup(value: TextNode | undefined): value is TextGroup {
  return typeof value === "object" && !Array.isArray(value);
}

function keysOf(group: TextGroup, prefix: string): readonly string[] {
  return Object.entries(group).flatMap(([name, value]) =>
    isGroup(value) ? keysOf(value, `${prefix}${name}.`) : [`${prefix}${name}`],
  );
}

/** @param key The text being filled, for the message. */
function placeholderValue(
  key: string,
  name: string,
  values: Record<string, unknown>,
): string {
  if (name.startsWith(TERM_PREFIX)) {
    return text(name);
  }
  if (!Object.hasOwn(values, name)) {
    throw new Error(`text "${key}" needs a value for "${name}"`);
  }
  return String(values[name]);
}
