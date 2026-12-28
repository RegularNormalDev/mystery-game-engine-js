// The final answer flow in the menu: which settings it offers and what plays it.
import {
  DEBUG_FIELD,
  FINAL_ANSWER_SET_FIELD,
  GLOBAL_FIELD,
  PLAYERS_FIELD,
  POSITION_FIELD,
  SEED_FIELD,
} from "../shared/menu/flow-screen.js";
import { playFinalAnswerMatch } from "./play-final-answer.js";
import { text } from "../shared/view/texts.js";

/** @type {import("../shared/menu/flow-screen.js").FlowScreen} */
export const FINAL_ANSWER_SCREEN = {
  command: "play-final-answer",
  title: text("finalAnswer.title"),
  about: text("finalAnswer.about").split("\n"),
  fields: [
    GLOBAL_FIELD,
    FINAL_ANSWER_SET_FIELD,
    PLAYERS_FIELD,
    POSITION_FIELD,
    SEED_FIELD,
    DEBUG_FIELD,
  ],
  play: playFinalAnswerMatch,
};
