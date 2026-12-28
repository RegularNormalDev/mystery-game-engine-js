// Shared by the evidence files whose cases are games of the CLI, not one
// command: reading the deal of a seed, and playing a game with its output
// attached to the report.
import { attachOutput } from "./evidence.js";
import { runCli, runCliOnTheClock } from "./run-cli.js";

/**
 * @typedef {object} Deal
 * @property {number[]} finalAnswerSet
 * @property {number[][]} held The Player Set of each position, from index 1.
 * @property {number[]} remaining
 */

/**
 * The items a game deals, from the play.start line that --debug writes.
 *
 * @param {string[]} args The command and its options, without --debug.
 * @returns {Promise<Deal>}
 */
export async function dealOf(args) {
  const { stderr } = await runCli([...args, "--debug"], "");
  const start = stderr
    .split("\n")
    .filter(Boolean)
    .map((text) => JSON.parse(text))
    .find(({ event }) => event === "play.start");
  const itemsOf = (kind) =>
    start.subsets.filter((subset) => subset.kind === kind);
  const held = [];
  for (const { items, ownerPosition } of itemsOf("PlayerSet")) {
    held[ownerPosition] = items;
  }
  const [{ items: finalAnswerSet }] = itemsOf("FinalAnswerSet");
  return { finalAnswerSet, held, remaining: start.remainingItemSet };
}

/**
 * Plays one game and attaches its output to the running test.
 *
 * @param {string[]} args
 * @param {string} [input] Typed lines, each ending with a newline.
 * @returns {Promise<string>} What the game printed.
 */
export async function playGame(args, input = "") {
  const { stdout } = await runCli(args, input);
  await attachOutput(stdout);
  return stdout;
}

/**
 * Plays one game on the real clock and attaches its output.
 *
 * @param {string[]} args
 * @param {{ at: number, line: string }[]} steps
 * @returns {Promise<string>}
 */
export async function playOnTheClock(args, steps) {
  const { stdout } = await runCliOnTheClock(args, steps);
  await attachOutput(stdout);
  return stdout;
}

/**
 * Plays several games and attaches their outputs as one, in order.
 *
 * @param {{ args: string[], input?: string }[]} games
 * @returns {Promise<string[]>} What each game printed.
 */
export async function playGames(games) {
  const outputs = [];
  for (const { args, input = "" } of games) {
    outputs.push((await runCli(args, input)).stdout);
  }
  await attachOutput(
    outputs
      .map(
        (stdout, index) =>
          `$ mystery ${games[index].args.join(" ")}\n${stdout}`,
      )
      .join("\n"),
  );
  return outputs;
}

/**
 * The options of the spec's sizes: 10 items, a Final Answer Set of 2 and
 * Player Sets of 2, for this many players (3 is the spec's P, 4 its P4).
 *
 * @param {number} [players]
 * @returns {string[]}
 */
export function specSizes(players = 3) {
  return [
    ...["--players", String(players), "--player-set", "2"],
    ...["--final-answer-set", "2", "--global", "10"],
  ];
}

/**
 * The arguments of a play-match game with the spec's sizes.
 *
 * @param {string} seed
 * @param {string} position The client's seat.
 * @param {number} [players]
 * @returns {string[]}
 */
export function specMatch(seed, position, players = 3) {
  return [
    ...["play-match", "--seed", seed, ...specSizes(players)],
    ...["--position", position],
  ];
}

/**
 * The game where you, at position 1 of the spec's P, guess an item player 3
 * holds and one of the Remaining Item Set: player 2 skips, and player 3
 * shows the item to you alone.
 *
 * @returns {Promise<{ game: { args: string[], input: string }, shown: number }>}
 */
export async function thirdShowsYourGuess() {
  const args = specMatch("7", "1");
  const { held, remaining } = await dealOf(args);
  const shown = held[3][0];
  return { game: { args, input: `guess ${shown} ${remaining[0]}\n` }, shown };
}
