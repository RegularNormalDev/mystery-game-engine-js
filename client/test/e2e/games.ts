// Shared by the evidence files whose cases are games of the CLI, not one
// command: reading the deal of a seed, and playing a game with its output
// attached to the report.
import { SubsetKind } from "mystery-game-engine";
import type { Partition } from "mystery-game-engine";

import { attachOutput } from "./evidence.ts";
import { runCli, runCliOnTheClock } from "./run-cli.ts";
import type { TypedStep } from "./run-cli.ts";
import { itemAt } from "../support/item-at.ts";

export type Deal = {
  readonly finalAnswerSet: readonly number[];
  /** The Player Set of each position, from index 1. */
  readonly held: readonly (readonly number[])[];
  readonly remaining: readonly number[];
};

/** What play.start says of the deal. */
type DealEvent = Pick<Partition, "subsets" | "remainingItemSet">;

/** One game to play. */
type Game = { readonly args: readonly string[]; readonly input?: string };

/**
 * The items a game deals, from the play.start line that --debug writes.
 *
 * @param args The command and its options, without --debug.
 */
export async function dealOf(args: readonly string[]): Promise<Deal> {
  const { stderr } = await runCli([...args, "--debug"], "");
  const start: DealEvent = stderr
    .split("\n")
    .filter(Boolean)
    .map((text) => JSON.parse(text))
    .find(({ event }) => event === "play.start");
  const held: (readonly number[])[] = [];
  for (const { items, ownerPosition } of start.subsets) {
    if (ownerPosition !== null) {
      held[ownerPosition] = items;
    }
  }
  const finalAnswerSet = start.subsets.find(
    ({ kind }) => kind === SubsetKind.FinalAnswerSet,
  );
  return {
    finalAnswerSet: finalAnswerSet?.items ?? [],
    held,
    remaining: start.remainingItemSet,
  };
}

/**
 * The first item of a Player Set.
 *
 * @param position Who holds it.
 */
export function firstHeld(held: Deal["held"], position: number): number {
  return itemAt(itemAt(held, position), 0);
}

/**
 * Plays one game and attaches its output to the running test.
 *
 * @param input Typed lines, each ending with a newline.
 * @returns What the game printed.
 */
export async function playGame(
  args: readonly string[],
  input: string = "",
): Promise<string> {
  const { stdout } = await runCli(args, input);
  await attachOutput(stdout);
  return stdout;
}

/** Plays one game on the real clock and attaches its output. */
export async function playOnTheClock(
  args: readonly string[],
  steps: readonly TypedStep[],
): Promise<string> {
  const { stdout } = await runCliOnTheClock(args, steps);
  await attachOutput(stdout);
  return stdout;
}

/**
 * Plays several games and attaches their outputs as one, in order.
 *
 * @returns What each game printed.
 */
export async function playGames<const Games extends readonly Game[]>(
  games: Games,
): Promise<{ readonly [Index in keyof Games]: string }> {
  const outputs: string[] = [];
  const shown: string[] = [];
  for (const { args, input = "" } of games) {
    const { stdout } = await runCli(args, input);
    outputs.push(stdout);
    shown.push(`$ mystery ${args.join(" ")}\n${stdout}`);
  }
  await attachOutput(shown.join("\n"));
  // eslint-disable-next-line @typescript-eslint/consistent-type-assertions -- one output for each game, in order
  return outputs as { [Index in keyof Games]: string };
}

/**
 * The options of the spec's sizes: 10 items, a Final Answer Set of 2 and
 * Player Sets of 2, for this many players (3 is the spec's P, 4 its P4).
 */
export function specSizes(players: number = 3): readonly string[] {
  return [
    ...["--players", String(players), "--player-set", "2"],
    ...["--final-answer-set", "2", "--global", "10"],
  ];
}

/**
 * The arguments of a play-match game with the spec's sizes.
 *
 * @param position The client's seat.
 */
export function specMatch(
  seed: string,
  position: string,
  players: number = 3,
): readonly string[] {
  return [
    ...["play-match", "--seed", seed, ...specSizes(players)],
    ...["--position", position],
  ];
}

/**
 * The game where you, at position 1 of the spec's P, guess an item player 3
 * holds and one of the Remaining Item Set: player 2 skips, and player 3
 * shows the item to you alone.
 */
export async function thirdShowsYourGuess(): Promise<{
  readonly game: Game;
  readonly shown: number;
}> {
  const args = specMatch("7", "1");
  const { held, remaining } = await dealOf(args);
  const shown = firstHeld(held, 3);
  return { game: { args, input: `guess ${shown} ${remaining[0]}\n` }, shown };
}
