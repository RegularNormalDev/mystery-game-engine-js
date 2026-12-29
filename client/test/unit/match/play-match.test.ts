import assert from "node:assert/strict";
import { describe, test } from "node:test";

import { playMatch } from "../../../src/match/play-match.ts";
import { defaultOptions } from "../../../src/shared/command-line/arguments.ts";
import type { CommandOptions } from "../../../src/shared/command-line/arguments.ts";
import { FakeTerminal } from "../../support/fake-terminal.ts";
import { FakeClock } from "../../support/fake-clock.ts";
import { makeContext } from "../../support/menu-session.ts";
import { createAnimation } from "../../../src/shared/view/animation.ts";
import { TIME_UP } from "../../../src/shared/terminal/key-terminal.ts";
import type {
  Answer,
  Timer,
} from "../../../src/shared/terminal/key-terminal.ts";
import { itemAt } from "../../support/item-at.ts";

const smallest = {
  global: 3,
  players: 2,
  "final-answer-set": 1,
  "player-set": 1,
  position: 1,
};
// The sets of the smallest match with the random source of makeContext(1),
// so a test can aim: the Final Answer Set is 2, the client holds 1 and the
// bot at 2 holds 3.
const answer = 2;
const own = 1;
const ofBot = 3;

async function play(
  replies: readonly Answer[],
  options: Partial<CommandOptions> = {},
) {
  const terminal = new FakeTerminal(replies);
  const events: Record<string, unknown>[] = [];
  const context = {
    ...makeContext(1, terminal),
    debugLog: (event: string, fields?: Record<string, unknown>) =>
      events.push({ event, ...fields }),
  };
  const all = { ...defaultOptions(), ...smallest, ...options };
  await playMatch(all, context);
  return { ...terminal, lines: terminal.lines, events };
}

describe("play-match", () => {
  test("welcomes, shows the seat, then reminds the sets before asking", async () => {
    const { lines } = await play([]);
    assert.deepEqual(lines, [
      "A mystery hides in the Global Item Set of 3 items: 1 of them form the Final Answer Set, which nobody holds.",
      "2 players each hold some of the other items. Guess to make them show you what they hold, and narrow the mystery down.",
      "Then, when you are sure, dare to name the Final Answer Set. Right, and you win at once. Wrong, and you are out of the game for good.",
      "Only the brave who are sure should answer. Good luck.",
      "",
      "You are player 1 of 2.",
      "",
      "Global Item Set: 1 2 3",
      `Your Player Set: ${own}`,
      "Shown to you: nothing yet",
      "",
      "No move: the match stopped.",
    ]);
  });

  test("the welcome names the Remaining Item Set when it has items", async () => {
    const options = { global: 6, players: 3, "final-answer-set": 1 };
    const { lines } = await play([], options);
    assert.deepEqual(lines.slice(1, 3), [
      "3 players each hold some of the other items. The 2 left over form the Remaining Item Set: nobody holds them, and nobody can ever show them.",
      "Guess to make the others show you what they hold, and narrow the mystery down. When nobody shows anything, remember that the items may hide in the Remaining Item Set too.",
    ]);
    assert.match(itemAt(lines, 3), /^Then, when you are sure, dare to name/);
  });

  test("each turn and the end are paragraphs of their own", async () => {
    const { lines } = await play([`answer ${answer}`]);
    const turnAt = lines.indexOf(`Player 1 answers ${answer}: Won`);
    assert.equal(lines[turnAt - 1], "");
    assert.deepEqual(lines.slice(turnAt + 1), [
      "",
      `Final Answer Set: ${answer}`,
      "Winner: player 1",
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
  });

  test("the reminder comes before every prompt, with what was shown", async () => {
    const replies = [`guess ${ofBot}`, "skip", `answer ${answer}`];
    const { lines, prompts } = await play(replies);
    const reminders = lines.filter((line) => line.startsWith("Global Item"));
    assert.equal(reminders.length, prompts.length);
    assert.ok(lines.includes(`Shown to you: ${ofBot} by player 2`));
  });

  test("the guess to respond to is just above the prompt", async () => {
    const { lines } = await play([
      `guess ${ofBot}`,
      "skip",
      `answer ${answer}`,
    ]);
    const askedAt = lines.findIndex((line) =>
      line.includes("You have to respond"),
    );
    assert.ok(askedAt > 0);
    assert.match(itemAt(lines, askedAt - 1), /^Shown to you: /);
    assert.equal(lines[askedAt + 1], "");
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

  test("after a refused move the prompt comes at once, with no reminder", async () => {
    const { lines } = await play(["guess 9", `answer ${answer}`]);
    const refused = lines.indexOf(
      "Invalid move: item is not in the global item set. Try again.",
    );
    const reminders = lines.filter((line) =>
      line.startsWith("Global Item Set"),
    );
    assert.equal(reminders.length, 1);
    assert.ok(
      !lines.slice(refused).some((line) => line.startsWith("Your Player Set")),
    );
    assert.equal(lines[refused + 1], "");
    assert.match(itemAt(lines, refused + 2), /^Player 1 answers/);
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

  test("a seed the engine rejects gets no welcome either", async () => {
    const terminal = new FakeTerminal([]);
    const options = { ...defaultOptions(), ...smallest };
    await playMatch(options, makeContext(0, terminal));
    assert.deepEqual(terminal.lines, [
      "Cannot play: the seed must be a whole number from 1 to 2147483646",
    ]);
  });

  test("debug gets the sets the match is played with", async () => {
    const { events } = await play([`answer ${answer}`]);
    const start = itemAt(events, 0);
    const [, end] = events;
    assert.equal(start.event, "play.start");
    assert.ok(Array.isArray(start.subsets));
    assert.deepEqual(
      start.subsets.map(({ items }) => items[0]),
      [answer, own, ofBot],
    );
    assert.deepEqual(start.remainingItemSet, []);
    assert.deepEqual(end, { event: "play.end", winnerPosition: 1 });
  });
});

// A player who takes this long over every move: the clock moves on while the
// terminal waits for the line.
class SlowTerminal extends FakeTerminal {
  #clock: FakeClock;
  #secondsPerMove: number;

  constructor(
    replies: readonly Answer[],
    clock: FakeClock,
    secondsPerMove: number,
  ) {
    super(replies);
    this.#clock = clock;
    this.#secondsPerMove = secondsPerMove;
  }

  override async ask(prompt: string): Promise<Answer> {
    this.#clock.advance(this.#secondsPerMove);
    return super.ask(prompt);
  }
}

async function playTimed(replies: readonly Answer[], secondsPerMove: number) {
  const clock = new FakeClock(100);
  const terminal = new SlowTerminal(replies, clock, secondsPerMove);
  const context = { ...makeContext(1, terminal), now: clock.now };
  const options = { ...defaultOptions(), ...smallest, "turn-time": 10 };
  await playMatch(options, context);
  return terminal.lines;
}

describe("play-match with a time limit", () => {
  test("says how long the client has before asking", async () => {
    const lines = await playTimed([], 1);
    assert.ok(lines.includes("You have 10 seconds."));
  });

  test("a move in time is sent", async () => {
    const lines = await playTimed([`answer ${answer}`], 9);
    assert.ok(lines.includes(`Player 1 answers ${answer}: Won`));
    assert.equal(lines.at(-1), "Winner: player 1");
  });

  test("a move after the time is not sent, and the turn is lost", async () => {
    const lines = await playTimed([`answer ${answer}`], 10);
    assert.ok(
      lines.includes("Time is up: your move came too late and was not sent."),
    );
    assert.ok(lines.includes("Player 1 ran out of time and lost the turn."));
    assert.ok(!lines.includes(`Player 1 answers ${answer}: Won`));
  });
});

// An animation that records its delays instead of waiting.
function recordingAnimation() {
  const delays: number[] = [];
  const sleep = async (ms: number) => {
    delays.push(ms);
  };
  return { animation: createAnimation({ speed: 1, sleep }), delays };
}

// As the key terminal: TIME_UP comes only once the time is over.
class CountdownTerminal extends FakeTerminal {
  /** How many lines were printed before each prompt. */
  askedAt: number[] = [];

  #clock: FakeClock;

  constructor(replies: readonly Answer[], clock: FakeClock) {
    super(replies);
    this.#clock = clock;
  }

  override async ask(prompt: string, timer?: Timer): Promise<Answer> {
    this.askedAt.push(this.lines.length);
    const reply = await super.ask(prompt, timer);
    if (reply === TIME_UP && timer !== undefined) {
      this.#clock.advance(timer.endsAt - this.#clock.now());
    }
    return reply;
  }
}

// Replies after the Enter that starts the match: its prompt is the first.
async function playAnimated(
  replies: readonly Answer[],
  options: Partial<CommandOptions> = {},
) {
  const clock = new FakeClock(100);
  const terminal = new CountdownTerminal(["", ...replies], clock);
  const { animation, delays } = recordingAnimation();
  const context = {
    ...makeContext(1, terminal),
    now: clock.now,
    animation,
  };
  const all = { ...defaultOptions(), ...smallest, ...options };
  await playMatch(all, context);
  return { terminal, delays };
}

describe("play-match with animation", () => {
  test("the turns and the end come after a pause, typed out", async () => {
    const { terminal, delays } = await playAnimated([`answer ${answer}`]);
    assert.ok(terminal.lines.includes(`Player 1 answers ${answer}`));
    assert.equal(terminal.lines.at(-1), "Winner: player 1");
    assert.equal(delays.filter((ms) => ms === 500).length, 2);
  });

  // The line a reveal leaves on screen: what follows its last redraw.
  const shownLine = (line: string) => line.split("\r\u001b[K").at(-1);

  test("a Final Answer is checked behind a spinner, then the verdict", async () => {
    const { terminal } = await playAnimated([`answer ${answer}`]);
    const lines = terminal.lines.map(shownLine);
    const head = lines.indexOf(`Player 1 answers ${answer}`);
    assert.deepEqual(lines.slice(head, head + 3), [
      `Player 1 answers ${answer}`,
      "",
      "  \u{1F3C6} Won",
    ]);
    assert.ok(
      terminal.lines.some((line) => line.includes("Checking the Final Answer")),
    );
  });

  test("each response to a guess is revealed on its own line", async () => {
    const replies = [`guess ${ofBot}`, "skip", `answer ${answer}`];
    const { terminal } = await playAnimated(replies);
    const lines = terminal.lines.map(shownLine);
    const head = lines.indexOf(`Player 1 guesses ${ofBot}`);
    assert.deepEqual(lines.slice(head, head + 3), [
      `Player 1 guesses ${ofBot}`,
      "",
      `  \u{1F0CF} Player 2 shows ${ofBot}`,
    ]);
    assert.ok(
      terminal.lines.some((line) => line.includes("Player 2 is thinking")),
    );
  });

  test("the client's own response comes at once, as You", async () => {
    const replies = [`guess ${ofBot}`, "skip", `answer ${answer}`];
    const { terminal } = await playAnimated(replies);
    const lines = terminal.lines.map(shownLine);
    assert.ok(lines.includes("  · You skip"));
    assert.ok(
      !terminal.lines.some((line) => line.includes("Player 1 is thinking")),
    );
  });

  test("the welcome is typed before the game starts, so it takes no time of the turn", async () => {
    const clock = new FakeClock(100);
    const terminal = new CountdownTerminal([""], clock);
    // Each wait moves the clock on, as a real one would.
    const sleep = async (ms: number) => clock.advance(ms / 1000);
    const context = {
      ...makeContext(1, terminal),
      now: clock.now,
      animation: createAnimation({ speed: 1, sleep }),
    };
    const options = { ...defaultOptions(), ...smallest, "turn-time": 10 };
    await playMatch(options, context);
    const typedUntil = clock.now();
    assert.ok(typedUntil > 100, "the welcome is typed out");
    assert.match(itemAt(terminal.lines, 0), /^A mystery hides/);
    // 10 s, and 4 s of animation allowance, from the end of the welcome.
    assert.equal(itemAt(terminal.timers, 1).endsAt, typedUntil + 14);
  });

  test("after the welcome the match waits for Enter, then starts", async () => {
    const { terminal } = await playAnimated([]);
    assert.equal(terminal.prompts[0], "Press Enter to start.");
    const start = itemAt(terminal.askedAt, 0);
    assert.match(itemAt(terminal.lines, start - 2), /^Only the brave/);
    assert.equal(terminal.lines[start - 1], "");
    assert.deepEqual(terminal.lines.slice(start, start + 2), [
      "",
      "You are player 1 of 2.",
    ]);
  });

  test("the time of the first turn starts after Enter", async () => {
    const clock = new FakeClock(100);
    const terminal = new CountdownTerminal(["", TIME_UP], clock);
    const waitingTerminal = Object.assign(terminal, {
      ask: async (prompt: string, timer?: Timer) => {
        if (prompt === "Press Enter to start.") {
          clock.advance(30);
        }
        return CountdownTerminal.prototype.ask.call(terminal, prompt, timer);
      },
    });
    const context = {
      ...makeContext(1, waitingTerminal),
      now: clock.now,
      animation: recordingAnimation().animation,
    };
    const options = { ...defaultOptions(), ...smallest, "turn-time": 10 };
    await playMatch(options, context);
    // Read for 30 s; then 10 s, and 4 s of animation allowance.
    assert.equal(itemAt(terminal.timers, 1).endsAt, 144);
  });

  test("Ctrl+C at the start ends with no game", async () => {
    const clock = new FakeClock(100);
    const terminal = new CountdownTerminal([], clock);
    const context = {
      ...makeContext(1, terminal),
      now: clock.now,
      animation: recordingAnimation().animation,
    };
    await playMatch({ ...defaultOptions(), ...smallest }, context);
    assert.deepEqual(terminal.prompts, ["Press Enter to start."]);
    assert.ok(
      !terminal.lines.some((line) => line.startsWith("You are player")),
    );
    assert.ok(!terminal.lines.includes("No move: the match stopped."));
  });

  test("a pipe never waits: no start prompt", async () => {
    const { prompts } = await play([]);
    assert.ok(!prompts.includes("Press Enter to start."));
  });

  test("the reminder and the prompt are not delayed", async () => {
    const { terminal, delays } = await playAnimated([]);
    const reminder = terminal.lines.indexOf("Global Item Set: 1 2 3");
    assert.ok(reminder > 0);
    assert.ok(!delays.includes(500), "no pause before them");
  });

  test("a time limit is counted down on the prompt", async () => {
    const { terminal } = await playAnimated([], { "turn-time": 10 });
    const timer = itemAt(terminal.timers, 1);
    // 10 s, and 4 s for the turns animated before it (2 players, Fast).
    assert.equal(timer.endsAt, 114);
    assert.equal(timer.label(7), "[7s] ");
    assert.ok(!terminal.lines.includes("You have 10 seconds."));
  });

  test("at the end of the countdown the turn is lost, and the match goes on", async () => {
    const replies: Answer[] = [TIME_UP, `answer ${answer}`];
    const { terminal } = await playAnimated(replies, { "turn-time": 10 });
    assert.ok(terminal.lines.includes("Time is up."));
    assert.ok(
      terminal.lines.includes("Player 1 ran out of time and lost the turn."),
    );
  });

  // Seed 1 with these sizes: player 1 guesses 6, player 2 skips, then the
  // client at 3 holds no 6 and skips too.
  const thirdSeat = {
    global: 6,
    players: 3,
    "final-answer-set": 1,
    position: 3,
  };

  test("the responses before the client's are revealed before its prompt", async () => {
    const { terminal } = await playAnimated(["skip"], thirdSeat);
    const lines = terminal.lines.map(shownLine);
    const head = lines.indexOf("Player 1 guesses 6");
    const prompt = itemAt(terminal.askedAt, 1);
    assert.deepEqual(lines.slice(head, prompt), [
      "Player 1 guesses 6",
      "",
      "  · Player 2 skips",
      "",
    ]);
    assert.deepEqual(lines.slice(prompt, prompt + 2), ["", "  · You skip"]);
    assert.equal(
      lines.filter((line) => line === "Player 1 guesses 6").length,
      1,
    );
    assert.equal(
      lines.filter((line) => line === "  · Player 2 skips").length,
      1,
    );
  });

  test("with a time limit, the earlier responses still think: the allowance pays", async () => {
    const options = { ...thirdSeat, "turn-time": 10 };
    const { terminal } = await playAnimated(["skip"], options);
    const prompt = itemAt(terminal.askedAt, 1);
    const before = terminal.lines.slice(0, prompt);
    assert.ok(before.some((line) => line.includes("Player 2 is thinking")));
    // 10 s, and 4 s for the guess revealed before the prompt (3 players, Fast).
    assert.equal(itemAt(terminal.timers, 1).endsAt, 114);
  });

  test("without animation the guess stays one line, after the response", async () => {
    const { lines } = await play(["skip"], thirdSeat);
    const reminder = lines.indexOf("Player 1 guesses 6. You have to respond.");
    const turn = lines.indexOf(
      "Player 1 guesses 6: player 2 skips, player 3 skips",
    );
    assert.ok(reminder >= 0 && turn > reminder);
    assert.ok(!lines.includes("Player 1 guesses 6"));
  });

  test("a bot decides behind a spinner before its turn shows", async () => {
    const { terminal } = await playAnimated(["skip"], thirdSeat);
    const head = terminal.lines.find((line) =>
      line.endsWith("Player 1 guesses 6"),
    );
    assert.ok(head?.includes("Player 1 is deciding"));
  });

  test("the client's own turn comes without deciding", async () => {
    const replies = [`guess ${ofBot}`, "skip", `answer ${answer}`];
    const { terminal } = await playAnimated(replies);
    assert.ok(
      !terminal.lines.some((line) => line.includes("Player 1 is deciding")),
    );
  });
});
