// Spec: prototype/deliverable5/interaction3/game/snapshot
// A whole session as plain data, with names instead of functions, so a client
// can write it down and bring the game back (D136). It is pure: it turns a
// session into data and back, and checks it. game-session keeps the state
// (D140). It never looks inside a move or an outcome: they are plain data.
import { validateGameSettings, validateRegistry } from "./game-settings.ts";
import { validateRandomState } from "../randomness/randomness.ts";
import { copyOf } from "../shared/copy.ts";
import { VALID, invalid, isInvalid } from "../shared/verdict.ts";
import type {
  ActionKind,
  ChainedActionKind,
  MainAction,
  MainActionKind,
} from "../action/action.ts";
import type { Partition } from "../item/item-collection.ts";
import type { MatchState, PlayedTurn } from "../match/match.ts";
import type { Check } from "../shared/verdict.ts";
import type { SubTurn } from "../turn/sub-turn.ts";
import type { TurnType } from "../turn/turn.ts";
import type { GameSession } from "./game-session.ts";
import type { GameSettings, Registry } from "./game-settings.ts";
import type { Seat } from "./seats.ts";

/**
 * It goes up when the form of a snapshot changes, or the meaning of something
 * in it, also the generator (D136). In version 1 the seats had no state, and
 * the bots had no seat.
 */
const SnapshotVersion = 2;

/** An action, with the name of its kind. */
type NamedAction = { readonly kind: string; readonly actorPosition: number };

type NamedSubTurn = Omit<SubTurn, "mainAction" | "required"> & {
  readonly mainAction: NamedAction;
  readonly required: readonly NamedAction[];
};

type NamedTurn = Omit<PlayedTurn, "action"> & {
  readonly action: NamedAction | null;
};

type NamedMatch = Omit<
  MatchState,
  "mainActions" | "subTurn" | "playedTurns"
> & {
  readonly mainActions: readonly string[];
  readonly subTurn: NamedSubTurn | null;
  readonly playedTurns: readonly NamedTurn[];
};

type NamedSettings = Omit<GameSettings, "mainActions" | "turnType"> & {
  readonly mainActions: readonly string[];
  readonly turnType: string;
};

/**
 * A saved game. It has every set and the random state, so it is as secret as
 * the session: it is for the client, and never for a player (D139).
 */
export type Snapshot = {
  readonly version: number;
  readonly settings: NamedSettings;
  readonly partition: Partition;
  readonly match: NamedMatch;
  readonly seats: readonly Seat[];
  /** Of whoever must act now, or null. */
  readonly remainingTime: number | null;
};

/**
 * @example
 * snapshotOf(session, 20).settings.turnType; // "SequentialMainTurn"
 *
 * @param remainingTime Of whoever must act now, or null.
 * @returns It shares nothing with the session.
 */
export function snapshotOf(
  session: GameSession,
  remainingTime: number | null,
): Snapshot {
  return copyOf({
    version: SnapshotVersion,
    settings: settingsWithNames(session.settings),
    partition: session.partition,
    match: matchWithNames(session.match),
    seats: session.seats,
    remainingTime,
  });
}

function settingsWithNames(settings: GameSettings): NamedSettings {
  return {
    ...settings,
    mainActions: settings.mainActions.map(nameOf),
    turnType: nameOf(settings.turnType),
  };
}

function matchWithNames(match: MatchState): NamedMatch {
  return {
    ...match,
    mainActions: match.mainActions.map(nameOf),
    subTurn: match.subTurn && subTurnWithNames(match.subTurn),
    playedTurns: match.playedTurns.map((turn) => ({
      ...turn,
      action: turn.action && actionWithName(turn.action),
    })),
  };
}

function subTurnWithNames(subTurn: SubTurn): NamedSubTurn {
  return {
    ...subTurn,
    mainAction: actionWithName(subTurn.mainAction),
    required: subTurn.required.map(actionWithName),
  };
}

function actionWithName(action: {
  readonly kind: ActionKind;
  readonly actorPosition: number;
}): NamedAction {
  return { ...action, kind: nameOf(action.kind) };
}

function nameOf({ name }: { readonly name: string }): string {
  return name;
}

/**
 * The settings with the real actions and turn type.
 *
 * @example
 * settingsWithKinds(snapshot.settings, engineRegistry()).turnType; // SequentialMainTurn
 *
 * @param registry One that has every name: validateSnapshot checks it.
 * @throws {Error} When a name is not in the registry.
 */
export function settingsWithKinds(
  settings: NamedSettings,
  registry: Registry,
): GameSettings {
  return {
    ...settings,
    mainActions: mainActionsWithNames(registry, settings.mainActions),
    turnType: found(
      turnTypeWithName(registry, settings.turnType),
      settings.turnType,
    ),
  };
}

/**
 * The match with the real actions.
 *
 * @example
 * matchWithKinds(snapshot.match, engineRegistry()).mainActions; // [GuessAction, FinalAnswerAction]
 *
 * @param registry One that has every name: validateSnapshot checks it.
 * @throws {Error} When a name is not in the registry.
 */
export function matchWithKinds(
  match: NamedMatch,
  registry: Registry,
): MatchState {
  return {
    ...match,
    mainActions: mainActionsWithNames(registry, match.mainActions),
    subTurn: match.subTurn && subTurnWithKinds(match.subTurn, registry),
    playedTurns: match.playedTurns.map((turn) => ({
      ...turn,
      action: turn.action && actionWithKind(turn.action, registry),
    })),
  };
}

function subTurnWithKinds(subTurn: NamedSubTurn, registry: Registry): SubTurn {
  const mainAction = actionWithKind(subTurn.mainAction, registry);
  const { requires } = mainAction.kind;
  return {
    ...subTurn,
    mainAction,
    required: subTurn.required.map((action) => ({
      ...action,
      kind: found<ChainedActionKind>(requires, action.kind),
    })),
  };
}

function actionWithKind(action: NamedAction, registry: Registry): MainAction {
  const kind = found(mainActionWithName(registry, action.kind), action.kind);
  return { ...action, kind };
}

function mainActionsWithNames(
  registry: Registry,
  names: readonly string[],
): readonly MainActionKind[] {
  return names.map((name) => found(mainActionWithName(registry, name), name));
}

function mainActionWithName(
  registry: Registry,
  name: string,
): MainActionKind | undefined {
  return registry.mainActions.find((kind) => kind.name === name);
}

function turnTypeWithName(
  registry: Registry,
  name: string,
): TurnType | undefined {
  return registry.turnTypes.find((turnType) => turnType.name === name);
}

/** What was looked up by its name, which validateSnapshot has checked. */
function found<Kind>(kind: Kind | null | undefined, name: string): Kind {
  if (kind === null || kind === undefined) {
    throw new Error(
      `the name must be in the registry: expected a known name, got ${name}`,
    );
  }
  return kind;
}

/**
 * Says whether a saved game can come back with this registry. The first
 * problem gives the reason. The sets, the seats and the rest of the match are
 * trusted, because only the client has the snapshot (D138).
 *
 * @example
 * validateSnapshot({ ...snapshot, version: 0 }, registry).reason; // "this snapshot has another version"
 */
export function validateSnapshot(
  snapshot: Snapshot,
  registry: Registry,
): Check {
  // In order: each check needs what the ones before it have checked.
  const checks: readonly (() => Check)[] = [
    () => validateVersion(snapshot),
    () => validateRegistry(registry),
    () => validateNames(snapshot, registry),
    () => validateGameSettings(settingsWithKinds(snapshot.settings, registry)),
    () => validateRandomState(snapshot.match.randomState),
  ];
  for (const check of checks) {
    const verdict = check();
    if (isInvalid(verdict)) {
      return verdict;
    }
  }
  return VALID;
}

function validateVersion(snapshot: Snapshot): Check {
  return snapshot.version === SnapshotVersion
    ? VALID
    : invalid("this snapshot has another version");
}

function validateNames(snapshot: Snapshot, registry: Registry): Check {
  const { turnType } = snapshot.settings;
  if (turnTypeWithName(registry, turnType) === undefined) {
    return invalid(`the turn type ${turnType} is not in the registry`);
  }
  const unknownName = mainActionNamesIn(snapshot).find(
    (name) => mainActionWithName(registry, name) === undefined,
  );
  if (unknownName !== undefined) {
    return invalid(`the main action ${unknownName} is not in the registry`);
  }
  const { subTurn } = snapshot.match;
  return subTurn === null ? VALID : validateRequiredNames(subTurn, registry);
}

/** Every place where a main action is. */
function mainActionNamesIn({ settings, match }: Snapshot): readonly string[] {
  const actions = [
    ...match.playedTurns.map((turn) => turn.action),
    match.subTurn && match.subTurn.mainAction,
  ];
  return [
    ...settings.mainActions,
    ...match.mainActions,
    ...actions.flatMap((action) => (action === null ? [] : [action.kind])),
  ];
}

/** The chained action comes from its main action, so its name must fit. */
function validateRequiredNames(
  subTurn: NamedSubTurn,
  registry: Registry,
): Check {
  const kind = mainActionWithName(registry, subTurn.mainAction.kind);
  const required = kind?.requires?.name;
  const wrong = subTurn.required.find((action) => action.kind !== required);
  return wrong === undefined
    ? VALID
    : invalid(`the chained action ${wrong.kind} is not in the registry`);
}
