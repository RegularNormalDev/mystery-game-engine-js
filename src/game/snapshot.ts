// Spec: prototype/deliverable5/interaction4/game/snapshot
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
 * in it, also the generator (D136). Version 2 had no number of events, and in
 * version 1 the seats had no state.
 */
const SnapshotVersion = 3;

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

/** The settings, with names instead of functions. A replay log has them too. */
export type NamedSettings = Omit<GameSettings, "mainActions" | "turnType"> & {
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
  /**
   * How many events the replay log had, or null when the game has no log. The
   * log itself is not here: the client keeps both (D157).
   */
  readonly eventCount: number | null;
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
    eventCount: session.log && session.log.events.length,
  });
}

/**
 * @example
 * settingsWithNames(completeGame(["a", "b"])).turnType; // "SequentialMainTurn"
 */
export function settingsWithNames(settings: GameSettings): NamedSettings {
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
 * The snapshot with null in every field that is left out: another program can
 * write down what is null in either way. It does not look inside a move or an
 * outcome: the action that made them does.
 *
 * @example
 * snapshotWithNulls(snapshot).eventCount; // null when the snapshot has none
 *
 * @param snapshot Not changed. One of another version comes back as it is,
 *   because its fields are not known.
 */
export function snapshotWithNulls(snapshot: Snapshot): Snapshot {
  if (snapshot.version !== SnapshotVersion) {
    return snapshot;
  }
  return {
    ...snapshot,
    settings: settingsWithNulls(snapshot.settings),
    partition: partitionWithNulls(snapshot.partition),
    match: matchWithNulls(snapshot.match),
    seats: snapshot.seats.map((seat) => ({
      ...seat,
      playerId: seat.playerId ?? null,
    })),
    remainingTime: snapshot.remainingTime ?? null,
    eventCount: snapshot.eventCount ?? null,
  };
}

/**
 * The same for the settings, which a replay log has too.
 *
 * @example
 * settingsWithNulls(log.settings).globalSize; // null when the log has none
 */
export function settingsWithNulls(settings: NamedSettings): NamedSettings {
  const { chosenPositions, globalSize, mainTurnLimit, timeLimits } = settings;
  return {
    ...settings,
    chosenPositions: chosenPositions ?? null,
    globalSize: globalSize ?? null,
    mainTurnLimit: mainTurnLimit ?? null,
    timeLimits: {
      mainTurn: timeLimits.mainTurn ?? null,
      response: timeLimits.response ?? null,
    },
  };
}

function partitionWithNulls(partition: Partition): Partition {
  return {
    ...partition,
    subsets: partition.subsets.map((subset) => ({
      ...subset,
      ownerPosition: subset.ownerPosition ?? null,
    })),
  };
}

function matchWithNulls(match: NamedMatch): NamedMatch {
  return {
    ...match,
    subTurn: match.subTurn ? subTurnWithNulls(match.subTurn) : null,
    playedTurns: match.playedTurns.map((turn) => ({
      ...turn,
      action: turn.action ?? null,
      move: turn.move ?? null,
    })),
  };
}

function subTurnWithNulls(subTurn: NamedSubTurn): NamedSubTurn {
  return {
    ...subTurn,
    mainMove: subTurn.mainMove ?? null,
    moves: subTurn.moves.map((each) => ({ ...each, move: each.move ?? null })),
  };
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

/**
 * @example
 * mainActionWithName(engineRegistry(), "GuessAction"); // GuessAction
 *
 * @returns Undefined when the registry does not have it.
 */
export function mainActionWithName(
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
    () => validateSnapshotNames(snapshot, registry),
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

function validateSnapshotNames(snapshot: Snapshot, registry: Registry): Check {
  const names = mainActionNamesIn(snapshot);
  const verdict = validateNames(snapshot.settings.turnType, names, registry);
  if (isInvalid(verdict)) {
    return verdict;
  }
  const { subTurn } = snapshot.match;
  return subTurn === null ? VALID : validateRequiredNames(subTurn, registry);
}

/**
 * Says whether the registry has this turn type and all these main actions, in
 * a saved game or in a replay log.
 *
 * @example
 * validateNames("SequentialMainTurn", ["Ask"], engineRegistry()).reason; // "the main action Ask is not in the registry"
 */
export function validateNames(
  turnType: string,
  mainActions: readonly string[],
  registry: Registry,
): Check {
  if (turnTypeWithName(registry, turnType) === undefined) {
    return invalid(`the turn type ${turnType} is not in the registry`);
  }
  const unknownName = mainActions.find(
    (name) => mainActionWithName(registry, name) === undefined,
  );
  if (unknownName !== undefined) {
    return invalid(`the main action ${unknownName} is not in the registry`);
  }
  return VALID;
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
  const unknownAction = subTurn.required.find(
    (action) => action.kind !== required,
  );
  return unknownAction === undefined
    ? VALID
    : invalid(
        `the chained action ${unknownAction.kind} is not in the registry`,
      );
}
