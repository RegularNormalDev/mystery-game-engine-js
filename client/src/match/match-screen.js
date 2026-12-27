// The match in the menu: which settings it offers and what plays it.
import {
  DEBUG_FIELD,
  POSITION_FIELD,
  SEED_FIELD,
  TIME_FIELDS,
} from "../shared/menu/flow-screen.js";
import { ROUND_SIZE_FIELDS } from "../shared/round/guess-round.js";
import { text } from "../shared/view/texts.js";
import { playMatch } from "./play-match.js";

/** @type {import("../shared/menu/flow-screen.js").FlowScreen} */
export const MATCH_SCREEN = {
  command: "play-match",
  title: text("match.title"),
  about: text("match.about").split("\n"),
  fields: [
    ...ROUND_SIZE_FIELDS,
    POSITION_FIELD,
    ...TIME_FIELDS,
    SEED_FIELD,
    DEBUG_FIELD,
  ],
  play: playMatch,
};
