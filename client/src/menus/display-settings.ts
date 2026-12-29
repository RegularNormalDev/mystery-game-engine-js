// The home menu's Settings: how fast games unroll, and whether their output
// uses emoji, for the whole run. The flows' own Settings choose what is
// played; these only how it is shown.
import { ANIMATION_SPEEDS, describeSpeed } from "../shared/view/animation.ts";
import { BACK, EXIT, runSettings } from "../shared/menu/menu-widget.ts";
import type {
  Leave,
  NumberField,
  SettingField,
  ToggleField,
} from "../shared/menu/menu-widget.ts";
import { text } from "../shared/view/texts.ts";
import type { KeyTerminal } from "../shared/terminal/key-terminal.ts";
import type { AnimationSetting } from "../shared/view/animation.ts";

const ANIMATION_FIELD: NumberField = {
  name: "animation",
  label: text("menu.animation"),
  min: 0,
  choices: ANIMATION_SPEEDS,
  describe: describeSpeed,
  hint: text("settingHints.animation"),
};
const EMOJI_FIELD: ToggleField = {
  name: "emoji",
  label: text("menu.emoji"),
  min: 0,
  toggle: true,
  hint: text("settingHints.emoji"),
};

/** The settings of the whole run, in screen order. */
export const HOME_SETTING_FIELDS: readonly SettingField[] = [
  ANIMATION_FIELD,
  EMOJI_FIELD,
];

/**
 * Shows the settings; going back keeps what was chosen.
 *
 * @example
 * await runDisplaySettings(terminal, session.animation); // BACK or EXIT
 */
export async function runDisplaySettings(
  terminal: KeyTerminal,
  setting: AnimationSetting,
): Promise<Leave> {
  const { outcome, values } = await runSettings(terminal, {
    title: text("menu.settings"),
    fields: HOME_SETTING_FIELDS,
    actions: [{ label: text("menu.backToMain"), value: BACK }],
    values: { animation: setting.speed(), emoji: setting.emoji() },
  });
  if (outcome === EXIT) {
    return EXIT;
  }
  if (typeof values.animation === "number") {
    setting.setSpeed(values.animation);
  }
  setting.setEmoji(values.emoji === true);
  return BACK;
}
