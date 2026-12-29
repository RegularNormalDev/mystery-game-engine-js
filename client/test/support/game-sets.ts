// The sets of a two player game, as the output tests print them.
import type { GameSets } from "../../src/shared/game/guess-game.ts";

export const partition: GameSets = {
  subsets: [
    { ownerPosition: null, items: [7] },
    { ownerPosition: 1, items: [1, 2] },
    { ownerPosition: 2, items: [3, 4] },
  ],
  remainingItemSet: [5, 6],
};
