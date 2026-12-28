// The status of a player in a match. Several modules need it: the match keeps
// it, and each main action says which status its player has after it.

/** @typedef {"Active" | "Eliminated" | "Winner"} Status */

export const PlayerStatus = Object.freeze({
  Active: "Active",
  Eliminated: "Eliminated",
  Winner: "Winner",
});
