// Spec: prototype/deliverable5/interaction4/replay/replay
// Plays a game again from its log, up to any event (D162). It starts a session
// and makes the same calls as the client did, so it has no rule of its own, and
// it keeps no state. game-session does not use this file.
import {
  markAway,
  markPresent,
  pause,
  reclaimSeat,
  replaceWithBot,
  restoreSession,
  resume,
  sendMove,
  startGameSession,
  tick,
} from "../game/game-session.ts";
import {
  mainActionWithName,
  settingsWithKinds,
  snapshotOf,
} from "../game/snapshot.ts";
import { VALID, invalid, isInvalid } from "../shared/verdict.ts";
import {
  EventType,
  eventWithNulls,
  logWithNulls,
  validateLog,
} from "./replay-log.ts";
import type { GameSession } from "../game/game-session.ts";
import type { Registry } from "../game/game-settings.ts";
import type { Check, Invalid } from "../shared/verdict.ts";
import type { ReplayEvent, ReplayLog, SeatEventType } from "./replay-log.ts";

/**
 * The session of the game after that many events, like the one of that moment,
 * with player numbers instead of IDs. Ask for its views at the time of the last
 * event: with a later one, a time limit could end. It always plays from the
 * start, so a client can go forward and back.
 *
 * @example
 * viewFor(replay(log, engineRegistry(), 3), 1, log.events[2].now);
 *
 * @param givenLog Not changed. Only for the client until the game is over (D161).
 * @param registry What each name in the log means.
 * @param eventCount Null or left out: all of them.
 * @returns Invalid with a reason, which says which event the game refused.
 *   Nothing is skipped or fixed.
 */
export function replay(
  givenLog: ReplayLog,
  registry: Registry,
  eventCount: number | null = null,
): GameSession | Invalid {
  const log = logWithNulls(givenLog);
  const verdict = validateLog(log, registry);
  if (isInvalid(verdict)) {
    return verdict;
  }
  const count = eventCount ?? log.events.length;
  if (!isEventCount(count, log)) {
    return invalid("the log has no such event");
  }
  const settings = settingsWithKinds(log.settings, registry);
  const session = startGameSession(settings, log.startedAt, log.seed);
  return isInvalid(session)
    ? session
    : sessionAfterEvents(session, log.events.slice(0, count), registry);
}

function isEventCount(count: number, log: ReplayLog): boolean {
  return Number.isInteger(count) && count >= 0 && count <= log.events.length;
}

/** @param first The session before these events. */
function sessionAfterEvents(
  first: GameSession,
  events: readonly ReplayEvent[],
  registry: Registry,
): GameSession | Invalid {
  let session = first;
  for (const [index, event] of events.entries()) {
    const next = sessionAfterEvent(session, event, registry);
    if (isInvalid(next)) {
      return invalid(`event ${index + 1} cannot be replayed: ${next.reason}`);
    }
    session = next;
  }
  return session;
}

/**
 * One more event. To go only forward, a client can keep the last session of a
 * replay and use this.
 *
 * @example
 * sessionAfterEvent(session, log.events[3], engineRegistry());
 *
 * @param session Changed, as with every call of a client. Go on with the
 *   returned one, which can be another one.
 * @returns Invalid with a reason when the game refuses the event.
 */
export function sessionAfterEvent(
  session: GameSession,
  givenEvent: ReplayEvent,
  registry: Registry,
): GameSession | Invalid {
  const event = eventWithNulls(givenEvent);
  // The game was saved and came back, so the same happens here (D158).
  if (event.type === EventType.Restored) {
    const snapshot = snapshotOf(session, event.remainingTime);
    return restoreSession(snapshot, registry, session.log);
  }
  const answer = playEvent(session, event, registry);
  return isInvalid(answer) ? answer : session;
}

type PlayedEvent = Exclude<ReplayEvent, { type: typeof EventType.Restored }>;

/** Makes the call of this event again, and gives its answer. */
function playEvent(
  session: GameSession,
  event: PlayedEvent,
  registry: Registry,
): unknown {
  switch (event.type) {
    case EventType.MoveSent: {
      const move = moveOfEvent(event, registry);
      return sendMove(session, event.player, move, event.now);
    }
    case EventType.Paused:
      return pause(session, event.now);
    case EventType.Resumed:
      return resume(session, event.now);
    case EventType.TimeExpired:
      return expireTime(session, event.now);
    default:
      return playSeatEvent(session, event);
  }
}

function expireTime(session: GameSession, now: number): Check {
  return tick(session, now) ? VALID : invalid("no time limit had ended");
}

type SeatCall = typeof markAway;
// A Map, because a log comes from outside: a record would also find the names
// that every object has, such as "toString".
const seatCalls: ReadonlyMap<string, SeatCall> = new Map<
  SeatEventType,
  SeatCall
>([
  [EventType.MarkedAway, markAway],
  [EventType.MarkedPresent, markPresent],
  [EventType.ReplacedWithBot, replaceWithBot],
  [EventType.SeatReclaimed, reclaimSeat],
]);

function playSeatEvent(
  session: GameSession,
  event: Extract<ReplayEvent, { type: SeatEventType }>,
): Check {
  const call = seatCalls.get(event.type);
  return call === undefined
    ? invalid("this event is not known")
    : call(session, event.player, event.now);
}

/** The move as the player sent it. */
function moveOfEvent(
  { action, move }: Extract<ReplayEvent, { type: typeof EventType.MoveSent }>,
  registry: Registry,
): unknown {
  return action === null
    ? move
    : { kind: mainActionWithName(registry, action), move };
}
