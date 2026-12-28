// The home menu's Settings: how fast games unroll, and whether their output
// uses emoji, for the whole run. The flows' own Settings choose what is
// played; these only how it is shown.
import { ANIMATION_SPEEDS, describeSpeed } from "../shared/view/animation.js";
import { BACK, EXIT, runSettings } from "../shared/menu/menu-widget.js";
import { text } from "../shared/view/texts.js";

/** @typedef {import("../shared/terminal/key-terminal.js").KeyTerminal} KeyTerminal */
/** @typedef {ReturnType<typeof import("../shared/view/animation.js").createAnimationSetting>} AnimationSetting */

const ANIMATION_FIELD = {
  name: "animation",
  label: text("menu.animation"),
  min: 0,
  choices: [...ANIMATION_SPEEDS],
  describe: describeSpeed,
  hint: text("settingHints.animation"),
};
const EMOJI_FIELD = {
  name: "emoji",
  label: text("menu.emoji"),
  min: 0,
  toggle: true,
  hint: text("settingHints.emoji"),
};

/** The settings of the whole run, in screen order. */
export const HOME_SETTING_FIELDS = Object.freeze([
  ANIMATION_FIELD,
  EMOJI_FIELD,
]);

/**
 * Shows the settings; going back keeps what was chosen.
 *
 * @example
 * await runDisplaySettings(terminal, session.animation); // BACK or EXIT
 *
 * @param {KeyTerminal} terminal
 * @param {AnimationSetting} setting
 * @returns {Promise<symbol>} BACK or EXIT.
 */
export async function runDisplaySettings(terminal, setting) {
  const { outcome, values } = await runSettings(terminal, {
    title: text("menu.settings"),
    fields: HOME_SETTING_FIELDS,
    actions: [{ label: text("menu.backToMain"), value: BACK }],
    values: { animation: setting.speed(), emoji: setting.emoji() },
  });
  if (outcome === EXIT) {
    return EXIT;
  }
  setting.setSpeed(values.animation);
  setting.setEmoji(values.emoji);
  return BACK;
}
