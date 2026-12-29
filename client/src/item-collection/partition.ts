// Builds subsets of a Global Item Set and partitions them with the engine's
// item-collection rules, so the module can be tried by hand and from
// Playwright. Subsets are written as kind[@owner]:items, joined by "/", such
// as final-answer-set:1/player-set@1:2,3.
import {
  SubsetKind,
  buildGlobalItemSet,
  findSubset,
  isInvalid,
  partitionItemSet,
} from "mystery-game-engine";

import type { ItemSubset, Partition } from "mystery-game-engine";
import { entryAt } from "../shared/entry-at.ts";
import { createSubsets } from "../shared/game/create-subsets.ts";
import { formatItems } from "../shared/view/formatting.ts";
import { ownValue } from "../shared/command-line/own-value.ts";
import { reportPrecondition } from "../shared/game/report-precondition.ts";
import { text } from "../shared/view/texts.ts";
import type { CommandContext, Terminal } from "../program/commands.ts";
import type { CommandOptions } from "../shared/command-line/arguments.ts";

/** What a subset is looked up by. */
type SubsetName = Pick<ItemSubset, "kind" | "ownerPosition">;

const NO_SUBSETS_WORDS = ["none", "[]"];
const WRITTEN_SUBSET = /^([A-Za-z][\w-]*)(?:@(-?\d+))?:(.*)$/;
const ITEMS = /^(\[\]|-?\d+(,-?\d+)*)?$/;
const KIND_BY_NAME: Readonly<Record<string, string>> = {
  "final-answer-set": SubsetKind.FinalAnswerSet,
  "player-set": SubsetKind.PlayerSet,
  remaining: SubsetKind.RemainingItemSet,
};
const NAME_BY_KIND = Object.fromEntries(
  Object.entries(KIND_BY_NAME).map(([name, kind]) => [kind, name]),
);

/**
 * @example
 * partitionItems({ global: 5, subsets: "final-answer-set:1/player-set@1:2", find: "", raw: false }, context);
 * // prints "Subset final-answer-set: 1", "Subset player-set@1: 2" and "Remaining Item Set: 3 4 5"
 *
 * @param options Needs subsets.
 * @returns 1 when the Global Item Set breaks its precondition.
 * @throws {Error} When the subsets are missing or badly written.
 */
export function partitionItems(
  options: CommandOptions,
  context: CommandContext,
): number | undefined {
  if (options.subsets === "") {
    throw new Error(text("errors.partitionNeedsSubsets"));
  }
  const records = parseSubsets(options.subsets);
  try {
    partitionInEngine(options, records, context);
    return undefined;
  } catch (error) {
    return reportPrecondition(error, context.terminal);
  }
}

function partitionInEngine(
  { global, items, find, raw }: CommandOptions,
  records: readonly ItemSubset[],
  { terminal }: CommandContext,
): void {
  const globalItemSet = items ?? buildGlobalItemSet(global);
  printGlobal(globalItemSet, terminal);
  const subsets = raw ? records : createSubsets(globalItemSet, records);
  if (isInvalid(subsets)) {
    terminal.print(text("partition.invalidSubset", { reason: subsets.reason }));
    return;
  }
  const partition = partitionAndShow(globalItemSet, subsets, terminal);
  if (partition === null) {
    return;
  }
  printOutcome(partition, find, terminal);
}

/** @param find kind[@owner] to look up, or "" for none. */
function printOutcome(
  partition: Partition,
  find: string,
  terminal: Terminal,
): void {
  terminal.print(
    text("play.remaining", { items: formatItems(partition.remainingItemSet) }),
  );
  if (find !== "") {
    terminal.print(describeFound(partition, parseKindAndOwner(find)));
  }
}

function printGlobal(
  globalItemSet: readonly number[],
  terminal: Terminal,
): void {
  terminal.print(
    text("play.globalItemSet", { items: formatItems(globalItemSet) }),
  );
}

/** @returns The partition, or null after printing why not. */
function partitionAndShow(
  globalItemSet: readonly number[],
  subsets: readonly ItemSubset[],
  terminal: Terminal,
): Partition | null {
  subsets.forEach((subset) =>
    terminal.print(describeSubset("partition.subset", subset)),
  );
  const partition = partitionItemSet(globalItemSet, subsets);
  if (!isInvalid(partition)) {
    return partition;
  }
  terminal.print(
    text("partition.invalidPartition", { reason: partition.reason }),
  );
  return null;
}

function describeFound(
  partition: Partition,
  { kind, ownerPosition }: SubsetName,
): string {
  const found = findSubset(partition, kind, ownerPosition);
  return found === null
    ? text("partition.notFound")
    : describeSubset("partition.found", found);
}

function describeSubset(
  key: string,
  { kind, items, ownerPosition }: ItemSubset,
): string {
  const owner = ownerPosition === null ? "" : `@${ownerPosition}`;
  const label = `${ownValue(NAME_BY_KIND, kind) ?? kind}${owner}`;
  return text(key, { label, items: formatItems(items) });
}

/**
 * @param value Subsets written kind[@owner]:items and joined by "/", or none.
 * @throws {Error} When a subset is not written kind[@owner]:items.
 */
function parseSubsets(value: string): readonly ItemSubset[] {
  if (NO_SUBSETS_WORDS.includes(value)) {
    return [];
  }
  return value.split("/").map(parseSubset);
}

/** @throws {Error} When it is not written kind[@owner]:items. */
function parseSubset(written: string): ItemSubset {
  const [, name = "", owner, items = ""] = partsOf(written);
  return {
    kind: ownValue(KIND_BY_NAME, name) ?? name,
    items: parseItems(items),
    ownerPosition: owner === undefined ? null : Number(owner),
  };
}

/** @returns The match: then the name, the owner if any, and the items. */
function partsOf(written: string): readonly (string | undefined)[] {
  const match = WRITTEN_SUBSET.exec(written);
  if (match === null || !ITEMS.test(match[3] ?? "")) {
    throw new Error(text("errors.badSubsets", { value: written }));
  }
  return match;
}

/** @param items Comma separated, "[]" or "". */
function parseItems(items: string): readonly number[] {
  return items === "" || items === "[]" ? [] : items.split(",").map(Number);
}

/**
 * @param value kind[@owner], as in --find player-set@2.
 * @throws {Error} When it is not kind[@owner].
 */
function parseKindAndOwner(value: string): SubsetName {
  return entryAt(parseSubsets(`${value}:[]`), 0);
}
