import assert from "node:assert/strict";
import { describe, test } from "node:test";

import { playMatch } from "../../../src/match/play-match.js";
import { defaultOptions } from "../../../src/shared/command-line/arguments.js";
import { FakeTerminal } from "../../support/fake-terminal.js";
import { makeContext } from "../../support/menu-session.js";

const smallest = {
  global: 3,
  players: 2,
  "final-answer-set": 1,
  "player-set": 1,
};
// The sets of the smallest match with the random source of makeContext(1),
// so a test can aim: the Final Answer Set is 2, the client holds 1 and the
// bot at 2 holds 3.
const answer = 2;
const own = 1;
const ofBot = 3;

async function play(replies, options = {}) {
  const terminal = new FakeTerminal(replies);
  const events = [];
  const context = {
    ...makeContext(1, terminal),
    debugLog: (event, fields) => events.push({ event, ...fields }),
  };
  const all = { ...defaultOptions(false), ...smallest, ...options };
  await playMatch(all, context);
  return { ...terminal, lines: terminal.lines, events };
}

describe("play-match", () => {
  test("shows the client their own set only, then asks", async () => {
    const { lines } = await play([]);
    assert.deepEqual(lines, [
      "Global Item Set: 1 2 3",
      `You are player 1 of 2. Your Player Set: ${own}`,
      "No move: the match stopped.",
    ]);
  });

  test("a correct Final Answer wins the match", async () => {
    const { lines } = await play([`answer ${answer}`]);
    assert.ok(lines.includes(`Player 1 answers ${answer}: Won`));
    assert.ok(lines.includes(`Final Answer Set: ${answer}`));
    assert.equal(lines.at(-1), "Winner: player 1");
  });

  test("an incorrect one leaves the other player as winner", async () => {
    const { lines } = await play([`answer ${own}`]);
    assert.ok(lines.includes(`Player 1 answers ${own}: Lost`));
    assert.ok(
      lines.includes(
        "Player 2 is the last player left and wins without answering.",
      ),
    );
    assert.equal(lines.at(-1), "Winner: player 2");
  });

  test("each turn is reported once, across several moves", async () => {
    // The bot guesses its own item, so the client must skip.
    const replies = [`guess ${ofBot}`, "skip"];
    const { lines } = await play([...replies, `answer ${answer}`]);
    const guessed = `Player 1 guesses ${ofBot}: player 2 shows ${ofBot}`;
    assert.equal(lines.filter((line) => line === guessed).length, 1);
    assert.equal(
      lines.filter((line) => line.startsWith("Global Item Set")).length,
      1,
    );
  });

  test("a move the engine refuses is explained and asked again", async () => {
    const { lines, prompts } = await play(["guess 9", `answer ${answer}`]);
    assert.ok(
      lines.includes(
        "Invalid move: item is not in the global item set. Try again.",
      ),
    );
    assert.equal(lines.at(-1), "Winner: player 1");
    assert.equal(prompts.length, 2);
  });

  test("words that are not a move are asked again", async () => {
    const { lines } = await play(["hello", "guess one", `answer ${answer}`]);
    const hint = "Enter: guess <items>, or answer <items>.";
    assert.equal(lines.filter((line) => line === hint).length, 2);
  });

  test("sizes the engine rejects are not played", async () => {
    const { lines, prompts } = await play([], { players: 1 });
    assert.deepEqual(lines, ["Cannot play: at least 2 players are needed"]);
    assert.equal(prompts.length, 0);
  });

  test("debug gets the sets the match is played with", async () => {
    const { events } = await play([`answer ${answer}`]);
    const [start, end] = events;
    assert.equal(start.event, "play.start");
    assert.deepEqual(
      start.subsets.map(({ items }) => items[0]),
      [answer, own, ofBot],
    );
    assert.deepEqual(start.remainingItemSet, []);
    assert.deepEqual(end, { event: "play.end", winnerPosition: 1 });
  });
});
