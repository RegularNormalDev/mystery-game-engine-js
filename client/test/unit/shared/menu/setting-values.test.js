// Every value a settings screen can show is written the same way: it starts
// with a lower-case letter or a digit ("off", "random", "turbo · 15 seconds",
// "10"). Labels and actions are names and keep their capital.
import assert from "node:assert/strict";
import { describe, test } from "node:test";

import { HOME_SETTING_FIELDS } from "../../../../src/menus/display-settings.js";
import { FINAL_ANSWER_SCREEN } from "../../../../src/final-answer/final-answer-screen.js";
import { GUESS_SCREEN } from "../../../../src/guess/guess-screen.js";
import { GUESSING_RESPONSE_SCREEN } from "../../../../src/guessing-response/guessing-response-screen.js";
import { MATCH_SCREEN } from "../../../../src/match/match-screen.js";
import { describeValue } from "../../../../src/shared/menu/menu-widget.js";

const SCREENS = [
  ["Settings", HOME_SETTING_FIELDS],
  ...[
    MATCH_SCREEN,
    FINAL_ANSWER_SCREEN,
    GUESS_SCREEN,
    GUESSING_RESPONSE_SCREEN,
  ].map((screen) => [screen.title, screen.fields]),
];

/**
 * @param {import("../../../../src/shared/menu/menu-widget.js").SettingField} field
 * @returns {unknown[]} Every kind of value the field can hold.
 */
function valuesOf(field) {
  if (field.toggle) {
    return [true, false];
  }
  return field.choices ?? [undefined, field.min];
}

const STARTS_LOWER = /^[\p{Ll}\d]/u;

describe("every setting value starts with a lower-case letter or a digit", () => {
  for (const [title, fields] of SCREENS) {
    for (const field of fields) {
      test(`${title}: ${field.label}`, () => {
        for (const value of valuesOf(field)) {
          const shown = describeValue(field, value);
          assert.match(shown, STARTS_LOWER, `${field.label} shows "${shown}"`);
        }
      });
    }
  }
});
