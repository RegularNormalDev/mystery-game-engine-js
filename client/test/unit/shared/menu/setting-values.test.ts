// Every value a settings screen can show is written the same way: it starts
// with a lower-case letter or a digit ("off", "random", "turbo · 15 seconds",
// "10"). Labels and actions are names and keep their capital.
import assert from "node:assert/strict";
import { describe, test } from "node:test";

import { HOME_SETTING_FIELDS } from "../../../../src/menus/display-settings.ts";
import { FINAL_ANSWER_SCREEN } from "../../../../src/final-answer/final-answer-screen.ts";
import { GUESS_SCREEN } from "../../../../src/guess/guess-screen.ts";
import { GUESSING_RESPONSE_SCREEN } from "../../../../src/guessing-response/guessing-response-screen.ts";
import { MATCH_SCREEN } from "../../../../src/match/match-screen.ts";
import { describeValue } from "../../../../src/shared/menu/menu-widget.ts";
import type {
  SettingField,
  SettingValue,
} from "../../../../src/shared/menu/menu-widget.ts";

const SCREENS: readonly {
  readonly title: string;
  readonly fields: readonly SettingField[];
}[] = [
  { title: "Settings", fields: HOME_SETTING_FIELDS },
  MATCH_SCREEN,
  FINAL_ANSWER_SCREEN,
  GUESS_SCREEN,
  GUESSING_RESPONSE_SCREEN,
];

/** @returns Every kind of value the field can hold. */
function valuesOf(field: SettingField): readonly SettingValue[] {
  if (field.toggle) {
    return [true, false];
  }
  return field.choices ?? [undefined, field.min];
}

const STARTS_LOWER = /^[\p{Ll}\d]/u;

describe("every setting value starts with a lower-case letter or a digit", () => {
  for (const { title, fields } of SCREENS) {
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
