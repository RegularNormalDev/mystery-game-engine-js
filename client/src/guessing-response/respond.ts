// Asks the engine how a player may respond to one guess, and optionally checks
// one response, so the guessing-response rules can be tried by hand and from
// Playwright.
import {
  InvalidResponse,
  ResponseType,
  SubsetKind,
  acceptResponse,
  allowedResponses,
  buildGlobalItemSet,
  isInvalid,
  matchingItems,
  partitionItemSet,
} from "mystery-game-engine";

import type {
  Invalid,
  Item,
  ItemSubset,
  Partition,
  Response,
} from "mystery-game-engine";
import { createSubsets } from "../shared/game/create-subsets.ts";
import { formatItems } from "../shared/view/formatting.ts";
import { reportPrecondition } from "../shared/game/report-precondition.ts";
import { text } from "../shared/view/texts.ts";
import type { CommandContext, Terminal } from "../program/commands.ts";
import type { CommandOptions } from "../shared/command-line/arguments.ts";

const REJECTED_CODE = 1;
const HELD_POSITION = 1;
const OTHERS_POSITION = 2;

/**
 * Player 1 holds `--held` and player 2 `--others`; `--responder` says which
 * player responds (default 1). `--correct` is the Final Answer Set; both only make the partition
 * look like a game. Without `--show` or `--skip` it shows the allowed responses.
 *
 * @example
 * respondToGuess({ global: 8, held: [3, 4, 5], guessed: [1, 4], show: 4 }, context);
 * // prints "Matching items: 4" and "Response accepted: Show 4"
 *
 * @param options Needs held and guessed.
 * @returns 1 when the engine rejects the sets or breaks a precondition.
 * @throws {Error} When a list is missing, or --show and --skip are both given.
 */
export function respondToGuess(
  options: CommandOptions,
  context: CommandContext,
): number | undefined {
  const { held, guessed } = options;
  const { terminal } = context;
  if (held === undefined || guessed === undefined) {
    throw new Error(text("errors.respondNeedsLists"));
  }
  const response = chosenResponse(options);
  const own = formatItems(setOfResponder(options));
  terminal.print(text("respond.responder", { position: options.responder }));
  terminal.print(text("respond.playerSet", { items: own }));
  terminal.print(text("result.guess", { items: formatItems(guessed) }));
  try {
    return respondInPartition(options, guessed, response, context);
  } catch (error) {
    return reportRejection(error, terminal);
  }
}

/**
 * @returns The response to check, or
 *   null when neither --show nor --skip was given.
 * @throws {Error} When both were given.
 */
function chosenResponse({ show, skip }: CommandOptions): Response | null {
  if (skip && show !== undefined) {
    throw new Error(text("errors.showAndSkip"));
  }
  if (skip) {
    return { type: ResponseType.Skip };
  }
  return show === undefined ? null : { type: ResponseType.Show, item: show };
}

function respondInPartition(
  options: CommandOptions,
  guessed: readonly Item[],
  response: Response | null,
  context: CommandContext,
): number | undefined {
  const { responder } = options;
  const partition = buildPartition(options);
  if (isInvalid(partition)) {
    const { reason } = partition;
    context.terminal.print(text("respond.cannotRespond", { reason }));
    return REJECTED_CODE;
  }
  showAllowed(matchingItems(partition, responder, guessed), context);
  if (response !== null) {
    const accepted = acceptResponse(partition, responder, guessed, response);
    printAccepted(accepted, context.terminal);
  }
  return undefined;
}

function printAccepted(accepted: Response, terminal: Terminal): void {
  const response = describeResponse(accepted);
  terminal.print(text("respond.accepted", { response }));
}

function showAllowed(
  matching: readonly Item[],
  { terminal, debugLog }: CommandContext,
): void {
  const allowed = allowedResponses(matching).map(describeResponse);
  debugLog("respond.result", { matching, allowed });
  terminal.print(text("respond.matching", { items: formatItems(matching) }));
  terminal.print(text("respond.allowed", { responses: allowed.join(", ") }));
}

/**
 * @returns The Player Set the responder holds, or none when the
 *   responder's position is not one the command gives a set.
 */
function setOfResponder({
  responder,
  held,
  others,
}: CommandOptions): readonly number[] {
  if (responder === HELD_POSITION) {
    return held ?? [];
  }
  return responder === OTHERS_POSITION ? (others ?? []) : [];
}

/**
 * @returns The partition, or what the engine says is invalid.
 * @throws {Error} When the Global Item Set breaks its precondition.
 */
function buildPartition(options: CommandOptions): Partition | Invalid {
  const globalItemSet = buildGlobalItemSet(options.global);
  const subsets = createSubsets(globalItemSet, givenSets(options));
  return isInvalid(subsets)
    ? subsets
    : partitionItemSet(globalItemSet, subsets);
}

/** The sets the user typed; one left out is no set. */
function givenSets({
  correct,
  held,
  others,
}: CommandOptions): readonly ItemSubset[] {
  const { FinalAnswerSet, PlayerSet } = SubsetKind;
  return [
    ...givenSet(FinalAnswerSet, correct, null),
    ...givenSet(PlayerSet, held, HELD_POSITION),
    ...givenSet(PlayerSet, others, OTHERS_POSITION),
  ];
}

function givenSet(
  kind: string,
  items: readonly Item[] | undefined,
  ownerPosition: number | null,
): readonly ItemSubset[] {
  return items === undefined ? [] : [{ kind, items, ownerPosition }];
}

function describeResponse(response: Response): string {
  return response.type === ResponseType.Skip
    ? text("respond.skip")
    : text("respond.show", { item: response.item });
}

/** @returns The exit code, undefined when only the response is refused. */
function reportRejection(
  error: unknown,
  terminal: Terminal,
): number | undefined {
  if (error instanceof InvalidResponse) {
    terminal.print(text("respond.invalidResponse", { reason: error.reason }));
    return undefined;
  }
  return reportPrecondition(error, terminal);
}
