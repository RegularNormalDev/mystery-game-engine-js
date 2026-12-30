// Cases A, W, L, V8, V9 and I18 to I26: prototype/deliverable5/interaction4/game/game-session
// Who plays each position: players who are away, bots that take a seat, and
// the pause when everyone is away.
import assert from "node:assert/strict";
import { describe, test } from "node:test";

import { GuessAction } from "../../src/action/guess.ts";
import {
  markAway,
  markPresent,
  pause,
  reclaimSeat,
  replaceWithBot,
  resume,
  sendMove,
} from "../../src/game/game-session.ts";
import { isGameOver } from "../../src/game/session-view.ts";
import { completeGame } from "../../src/game/game-settings.ts";
import { PlayerStatus } from "../../src/shared/player-status.ts";
import { guessOutcomeOf } from "../support/outcomes.ts";
import { show, skip } from "../support/player-sets.ts";
import { AlwaysHighest, shortSeed } from "../support/random-states.ts";
import {
  START,
  answer,
  guess,
  lastTurn,
  matchStays,
  play,
  start,
  statusesIn,
  threePlayers,
  timed,
  viewOf,
  winnersIn,
} from "../support/sessions.ts";
import { invalidReason } from "../support/verdicts.ts";
import type { GameSession } from "../../src/game/game-session.ts";
import type { SessionView } from "../../src/game/session-view.ts";
import type { GameSettings } from "../../src/game/game-settings.ts";
import type { Check } from "../../src/shared/verdict.ts";

const { Eliminated, Winner } = PlayerStatus;
const Accepted = { status: "Valid" };
/** The settings of the bot takeover: a bot always guesses [1, 2]. */
const onlyGuesses = {
  ...timed,
  mainActions: [GuessAction],
  mainTurnLimit: 6,
};
type SeatCall = (session: GameSession, playerId: string, now: number) => Check;
const seatCalls: readonly SeatCall[] = [
  markAway,
  markPresent,
  replaceWithBot,
  reclaimSeat,
];

/** The call must be accepted. */
function accepts(
  call: SeatCall,
  session: GameSession,
  id: string,
  now = START,
) {
  assert.deepEqual(call(session, id, now), Accepted, id);
}

/** A session where these players are marked as away, one after the other. */
function withAway(settings: GameSettings, ...ids: readonly string[]) {
  const session = start(settings);
  for (const id of ids) {
    accepts(markAway, session, id);
  }
  return session;
}

/** `a` guesses items that nobody holds at 110, and `c` skips at 111. */
const playGuessAndSkip = (session: GameSession) =>
  play(session, ["a", guess([9, 10]), 110], ["c", skip, 111]);

/** Who must act, and until when. */
const waitsFor = ({ positionsToAct, timeEndsAt }: SessionView) => [
  positionsToAct,
  timeEndsAt,
];
const statesIn = (view: SessionView) =>
  view.seatStates.map(({ state }) => state);
const outcomesIn = (view: SessionView) =>
  view.player.playedTurns.map(({ outcome }) => outcome);

describe("the seat states in a view", () => {
  test("V8 everyone sees them, in the order of the positions", () => {
    const session = start(threePlayers, AlwaysHighest);
    accepts(markAway, session, "b");
    for (const id of ["a", "b", "c"]) {
      const view = viewOf(session, id);
      assert.deepEqual(view.seatStates, [
        { position: 1, state: "Away" },
        { position: 2, state: "Present" },
        { position: 3, state: "Present" },
      ]);
      assert.doesNotMatch(JSON.stringify(view), /"[abc]"/);
    }
  });

  test("V9 the bots of the settings have a seat too", () => {
    const settings = {
      ...completeGame(["a"]),
      botCount: 2,
      chosenPositions: [2],
      mainActions: [GuessAction],
      mainTurnLimit: 6,
    };
    const view = viewOf(start(settings), "a");
    assert.deepEqual(statesIn(view), ["Bot", "Present", "Bot"]);
  });
});

describe("players who are away", () => {
  test("A1 and A12 nothing else changes until they must act", () => {
    const session = start(timed);
    accepts(markAway, session, "b", 105);
    for (const id of ["a", "b", "c"]) {
      const view = viewOf(session, id, 105);
      assert.deepEqual(statesIn(view), ["Present", "Away", "Present"]);
      assert.deepEqual(waitsFor(view), [[1], 130]);
    }
    // A12
    const own = viewOf(session, "b", 105);
    assert.deepEqual(own.player.playerSet, [5, 6]);
    assert.equal(own.seatStates[1]?.state, "Away");
  });

  test("A2 and A3 the Engine responds, and their main turn passes", () => {
    const session = withAway(timed, "b");
    const [guessed, skipped] = playGuessAndSkip(session);
    assert.deepEqual(guessed.player.subTurn?.actedPositions, [2]);
    assert.deepEqual(waitsFor(guessed), [[3], 120]);
    // A3
    assert.equal(skipped.player.playedTurns.length, 2);
    assert.deepEqual(lastTurn(skipped), {
      position: 2,
      action: null,
      move: null,
      outcome: "Away",
    });
    assert.deepEqual(waitsFor(skipped), [[3], 141]);
  });

  test("A4 and A5 a lost turn does not come back", () => {
    const session = start(timed);
    accepts(markAway, session, "a", 110);
    const away = viewOf(session, "a", 110);
    assert.deepEqual(outcomesIn(away), ["Away"]);
    assert.deepEqual(waitsFor(away), [[2], 140]);
    // A5
    accepts(markPresent, session, "a", 120);
    const back = viewOf(session, "a", 120);
    assert.deepEqual(statesIn(back), ["Present", "Present", "Present"]);
    assert.deepEqual(waitsFor(back), [[2], 140]);
  });

  test("A6 the Engine responds at once, and then their main turn passes too", () => {
    const session = start(timed);
    play(session, ["a", guess([5, 9])]);
    accepts(markAway, session, "b", 105);
    const view = viewOf(session, "a", 105);
    const [guessed, passed] = view.player.playedTurns;
    assert.ok(guessed);
    assert.deepEqual(
      [guessOutcomeOf(guessed).shownBy, guessOutcomeOf(guessed).shownItem],
      [2, 5],
    );
    assert.equal(passed?.outcome, "Away");
    assert.deepEqual(waitsFor(view), [[3], 135]);
  });

  test("A7 a time that had already ended is applied first", () => {
    const session = start(timed);
    accepts(markAway, session, "a", 130);
    const view = viewOf(session, "b", 130);
    assert.deepEqual(outcomesIn(view), ["OutOfTime"]);
    assert.deepEqual(waitsFor(view), [[2], 160]);
  });

  test("A8 a game with no time limit has away players too", () => {
    const view = viewOf(withAway(threePlayers, "a"), "b");
    assert.deepEqual(outcomesIn(view), ["Away"]);
    assert.deepEqual(waitsFor(view), [[2], null]);
  });

  test("A9 a turn that passed counts for the limit of main turns", () => {
    const session = withAway({ ...timed, mainTurnLimit: 2 }, "b");
    const [, view] = play(session, ["a", guess([9, 10])], ["c", skip]);
    assert.equal(view.isGameOver, true);
    assert.equal(lastTurn(view).outcome, "Away");
  });

  test("A10 a player who is away can win, as the last one left", () => {
    const session = withAway(timed, "c");
    play(session, ["a", answer([1, 3])]);
    const [view] = play(session, ["b", answer([1, 4])]);
    assert.deepEqual(statusesIn(view), [Eliminated, Eliminated, Winner]);
    assert.equal(view.seatStates[2]?.state, "Away");
  });

  test("A11 a guess goes on without its player, and their next turn passes", () => {
    const session = start(timed);
    play(session, ["a", guess([7, 9])]);
    accepts(markAway, session, "a");
    const [, shown] = play(session, ["b", skip], ["c", show(7)]);
    assert.equal(guessOutcomeOf(lastTurn(shown)).shownBy, 3);
    const [, , , view] = play(
      session,
      ["b", guess([9, 10])],
      ["c", skip],
      ["c", guess([9, 10])],
      ["b", skip],
    );
    assert.deepEqual(
      [lastTurn(view).position, lastTurn(view).outcome],
      [1, "Away"],
    );
    assert.deepEqual(view.positionsToAct, [2]);
  });
});

describe("bot takeover", () => {
  const alone = { ...completeGame(["a"]), botCount: 2 };

  test("W1 the bot plays real main turns, so it can win", () => {
    const session = start(timed);
    accepts(replaceWithBot, session, "b", 105);
    const [guessed, view] = playGuessAndSkip(session);
    assert.deepEqual(guessed.player.subTurn?.actedPositions, [2]);
    assert.deepEqual(lastTurn(view).move, [1, 2]);
    assert.equal(statusesIn(view)[1], Winner);
  });

  test("W2 the bot plays at once when its player had to act", () => {
    const session = start(onlyGuesses);
    accepts(replaceWithBot, session, "a", 105);
    const view = viewOf(session, "a", 105);
    assert.deepEqual(view.player.subTurn?.mainMove, [1, 2]);
    assert.deepEqual(waitsFor(view), [[2], 115]);
  });

  test("W3 the player takes the seat back, and what the bot did stays", () => {
    const session = start(onlyGuesses);
    accepts(replaceWithBot, session, "a", 105);
    accepts(reclaimSeat, session, "a", 108);
    assert.equal(viewOf(session, "a", 108).seatStates[0]?.state, "Present");
    const views = play(
      session,
      ["b", skip, 108],
      ["c", skip, 108],
      ["b", guess([9, 10]), 108],
      ["c", skip, 108],
      ["a", skip, 108],
      ["c", guess([9, 10]), 108],
      ["a", skip, 108],
      ["b", skip, 108],
    );
    const view = views[7];
    assert.deepEqual(view.player.playedTurns[0]?.move, [1, 2]);
    assert.equal(view.player.playedTurns.length, 3);
    assert.equal(view.player.subTurn, null);
    assert.deepEqual(waitsFor(view), [[1], 138]);
  });

  test("W4 whoever takes their seat back is there", () => {
    const session = withAway(onlyGuesses, "b");
    const stateOfB = () => viewOf(session, "b").seatStates[1]?.state;
    accepts(replaceWithBot, session, "b");
    assert.equal(stateOfB(), "Bot");
    accepts(reclaimSeat, session, "b");
    assert.equal(stateOfB(), "Present");
  });

  test("W5 with no player of the client left, the bots finish the match", () => {
    const session = start(alone);
    accepts(replaceWithBot, session, "a");
    const view = viewOf(session, "a");
    assert.equal(view.isGameOver, true);
    assert.equal(winnersIn(view).length, 1);
  });

  test("W6 every such game ends with exactly one Winner", () => {
    for (let seed = 1; seed <= 200; seed += 1) {
      const session = start(alone, shortSeed(seed));
      // In a few of them the bots win before `a` can act: then the call is
      // refused, because the game is over (I22).
      if (!isGameOver(session)) {
        accepts(replaceWithBot, session, "a");
      }
      assert.equal(winnersIn(viewOf(session, "a")).length, 1, `${seed}`);
    }
  });

  test("W7 during a pause only the seat changes", () => {
    const session = start(onlyGuesses);
    pause(session, 110);
    accepts(replaceWithBot, session, "a", 115);
    const paused = viewOf(session, "b", 115);
    assert.deepEqual(waitsFor(paused), [[1], null]);
    assert.equal(paused.player.subTurn, null);
    assert.deepEqual(resume(session, 200), Accepted);
    const view = viewOf(session, "b", 200);
    assert.deepEqual(view.player.subTurn?.mainMove, [1, 2]);
    assert.deepEqual(waitsFor(view), [[2], 210]);
  });

  test("W8 a player who comes back during the pause loses nothing", () => {
    const session = start(onlyGuesses);
    pause(session, 110);
    accepts(replaceWithBot, session, "a", 115);
    accepts(reclaimSeat, session, "a", 120);
    resume(session, 200);
    assert.deepEqual(waitsFor(viewOf(session, "a", 200)), [[1], 220]);
  });

  test("W9 the bots finish the match only after the pause", () => {
    const session = start(alone);
    pause(session, START);
    accepts(replaceWithBot, session, "a");
    assert.equal(viewOf(session, "a").isGameOver, false);
    assert.deepEqual(resume(session, START), Accepted);
    assert.equal(viewOf(session, "a").isGameOver, true);
  });
});

/** L1: `b` and `c` are away, and then `a` goes away at 110. */
function everyoneAway(settings = timed): GameSession {
  const session = withAway(settings, "b", "c");
  accepts(markAway, session, "a", 110);
  return session;
}

/** L4: `a` is eliminated at 110, and the others are away. */
function onlyEliminatedPresent(): GameSession {
  const session = withAway(timed, "b", "c");
  play(session, ["a", answer([1, 3]), 110]);
  return session;
}

/** The game is paused, and this is who must act and how much time is left. */
function assertPaused(
  view: SessionView,
  position: number,
  time: number | null,
) {
  assert.equal(view.isPaused, true);
  assert.deepEqual(waitsFor(view), [[position], null]);
  assert.equal(view.remainingTime, time);
}

describe("when everyone is away", () => {
  test("L1 the game pauses, and the last one does not lose their turn", () => {
    const view = viewOf(everyoneAway(), "a", 110);
    assertPaused(view, 1, 20);
    assert.deepEqual(view.player.playedTurns, []);
  });

  test("L2 they come back, and play that same turn", () => {
    const session = everyoneAway();
    accepts(markPresent, session, "a", 300);
    assertPaused(viewOf(session, "a", 300), 1, 20);
    assert.deepEqual(resume(session, 310), Accepted);
    assert.deepEqual(waitsFor(viewOf(session, "a", 310)), [[1], 330]);
  });

  test("L3 somebody else comes back, so that turn passes", () => {
    const session = everyoneAway();
    accepts(markPresent, session, "b", 300);
    assert.deepEqual(resume(session, 310), Accepted);
    const view = viewOf(session, "b", 310);
    assert.deepEqual(outcomesIn(view), ["Away"]);
    assert.deepEqual(waitsFor(view), [[2], 340]);
  });

  test("L4 an eliminated player who is there does not count", () => {
    const view = viewOf(onlyEliminatedPresent(), "a", 110);
    assert.equal(statusesIn(view)[0], Eliminated);
    assert.equal(view.player.playedTurns.length, 1);
    assertPaused(view, 2, 30);
  });

  test("L5 the bots that replace them finish the match", () => {
    const session = onlyEliminatedPresent();
    accepts(replaceWithBot, session, "b", 110);
    accepts(replaceWithBot, session, "c", 110);
    assert.deepEqual(resume(session, 110), Accepted);
    const view = viewOf(session, "a", 110);
    assert.equal(view.isGameOver, true);
    assert.equal(winnersIn(view).length, 1);
  });

  test("L6 a response waits too", () => {
    const session = start(timed);
    play(session, ["a", guess([5, 9])]);
    accepts(markAway, session, "a");
    accepts(markAway, session, "c");
    accepts(markAway, session, "b", 105);
    const view = viewOf(session, "b", 105);
    assertPaused(view, 2, 5);
    assert.deepEqual(view.player.subTurn?.actedPositions, []);
  });

  test("L7 the bots do not go on without the only player", () => {
    const session = withAway({ ...completeGame(["a"]), botCount: 2 }, "a");
    const view = viewOf(session, "a");
    assertPaused(view, 1, null);
    assert.deepEqual(view.player.playedTurns, []);
  });

  test("L8 with no time limit there is no remaining time", () => {
    assertPaused(viewOf(everyoneAway(threePlayers), "a", 110), 1, null);
  });

  test("L9 what waited during a pause is played in resume", () => {
    const session = start(timed);
    pause(session, 110);
    for (const id of ["a", "b", "c"]) {
      accepts(markAway, session, id, 110);
    }
    accepts(markPresent, session, "c", 110);
    assert.deepEqual(resume(session, 200), Accepted);
    const view = viewOf(session, "c", 200);
    assert.deepEqual(outcomesIn(view), ["Away", "Away"]);
    assert.deepEqual(waitsFor(view), [[3], 230]);
  });

  test("L10 the seat of a bot does not count", () => {
    const session = withAway(timed, "b");
    accepts(replaceWithBot, session, "c");
    accepts(markAway, session, "a");
    assertPaused(viewOf(session, "a"), 1, 30);
  });
});

describe("invalid input", () => {
  /** The reasons of these calls, which change neither the match nor a seat. */
  function refusals(
    session: GameSession,
    playerId: string,
    calls: readonly SeatCall[],
    now = START,
  ): readonly string[] {
    const { seats } = session;
    const reasons = calls.map((call) =>
      invalidReason(matchStays(session, () => call(session, playerId, now))),
    );
    assert.deepEqual(session.seats, seats);
    return [...new Set(reasons)];
  }
  const doesNotHaveToAct = "this player does not have to act now";

  test("I18 calls that do not fit a player who is away", () => {
    const session = withAway(timed, "b");
    const reasons = refusals(session, "b", [markAway, reclaimSeat]);
    assert.deepEqual(reasons, ["this player is away"]);
  });

  test("I19 calls that do not fit a player who is present", () => {
    const reasons = refusals(start(timed), "b", [markPresent, reclaimSeat]);
    assert.deepEqual(reasons, ["this player is present"]);
  });

  test("I20 calls that do not fit a seat that a bot plays", () => {
    const session = start(onlyGuesses);
    accepts(replaceWithBot, session, "a");
    const calls = [markAway, markPresent, replaceWithBot];
    const reasons = refusals(session, "a", calls);
    assert.deepEqual(reasons, ["a bot plays for this player"]);
  });

  test("I21 the seat of an eliminated player does not change", () => {
    const session = start(timed);
    play(session, ["a", answer([1, 3])]);
    const reasons = refusals(session, "a", seatCalls);
    assert.deepEqual(reasons, ["this player is eliminated"]);
  });

  test("I22 once the game is over, and for nobody of the client", () => {
    const over = start(timed);
    play(over, ["a", answer([1, 2])]);
    assert.deepEqual(refusals(over, "a", seatCalls), ["this game is over"]);
    const session = start({ ...completeGame(["a"]), botCount: 2 });
    // @ts-expect-error -- a client without a compiler can send no ID, and a bot has none
    const strangers: readonly string[] = ["z", null];
    for (const playerId of strangers) {
      const reasons = refusals(session, playerId, seatCalls);
      assert.deepEqual(reasons, ["this player is not in the game"]);
    }
  });

  test("I23 the game cannot go on while every player is away", () => {
    for (const session of [everyoneAway(), onlyEliminatedPresent()]) {
      const before = viewOf(session, "a", 110);
      const reason = invalidReason(
        matchStays(session, () => resume(session, 200)),
      );
      assert.equal(reason, "every player is away");
      assert.deepEqual(viewOf(session, "a", 200), before);
    }
  });

  test("I24 a move does not bring an away player back", () => {
    const session = withAway(timed, "b");
    const move = matchStays(session, () =>
      sendMove(session, "b", guess([7, 9]), START),
    );
    assert.equal(invalidReason(move), doesNotHaveToAct);
    assert.equal(viewOf(session, "b").seatStates[1]?.state, "Away");
  });

  test("I25 nor does it take a seat back from a bot", () => {
    const session = start(onlyGuesses);
    accepts(replaceWithBot, session, "a");
    const move = matchStays(session, () =>
      sendMove(session, "a", guess([7, 9]), START),
    );
    assert.equal(invalidReason(move), doesNotHaveToAct);
    assert.equal(viewOf(session, "a").seatStates[0]?.state, "Bot");
  });

  test("I26 the same calls are refused during a pause", () => {
    const session = start(timed);
    pause(session, 110);
    accepts(markAway, session, "b", 110);
    const reasons = refusals(session, "b", [markAway], 110);
    assert.deepEqual(reasons, ["this player is away"]);
  });
});
