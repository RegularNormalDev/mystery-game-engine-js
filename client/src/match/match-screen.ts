// The match in the menu: which settings it offers and what plays it.
import {
  DEBUG_FIELD,
  POSITION_FIELD,
  SEED_FIELD,
  TIME_FIELDS,
} from "../shared/menu/flow-screen.ts";
import { GAME_SIZE_FIELDS } from "../shared/game/guess-game.ts";
import { text } from "../shared/view/texts.ts";
import { playMatch } from "./play-match.ts";
import type { FlowScreen } from "../shared/menu/flow-screen.ts";

export const MATCH_SCREEN: FlowScreen = {
  command: "play-match",
  title: text("match.title"),
  about: text("match.about").split("\n"),
  fields: [
    ...GAME_SIZE_FIELDS,
    POSITION_FIELD,
    ...TIME_FIELDS,
    SEED_FIELD,
    DEBUG_FIELD,
  ],
  play: playMatch,
};
