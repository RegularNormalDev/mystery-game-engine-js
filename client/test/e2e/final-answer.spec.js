// Evidence that the engine's final-answer cases hold from the client side.
// Each case of prototype/deliverable4/interaction5/action/final-answer is typed into
// the browser terminal as a judge command, and a screenshot of the result is
// attached to the report. The Global Item Set is 1 to 9, as in the spec.
//
// The same file also holds the final-answer flows that run the CLI as a
// process, so the module has one place in the report.
//
// W1 and W2 are the outcome of one answer, which judge prints after the
// verdict.
//
// Not reachable from a client: P1 (a partition with no Final Answer Set),
// because judge always builds one; I7 (an empty answer to outcomeOfFinalAnswer),
// because judge checks the verdict first and stops there; A1 to A4 and P4
// (the action choice and the start of a main action), because the client has
// no command for startMainAction and the engine does not export
// requiredActions or activeOrPassive; and A5 to A10 and I10 (the methods of
// FinalAnswerAction, one by one), because the client plays the action
// through a session. The engine tests cover them. The cases of a match (F2,
// F3, F5 to F10) are games of play-final-answer, at the end of this file.
import { expect, test } from "@playwright/test";

import { countLines, runCli } from "./run-cli.js";
import { openTerminal, typeLine } from "./terminal-page.js";

const GLOBAL_SIZE = 9;
const NO_RESULT = /(Verdict|Outcome):/;

/**
 * @typedef {object} FinalAnswerCase
 * @property {string} id Case ID in the prototype.
 * @property {string} title
 * @property {string} correct Typed as --correct: the items of the Final Answer Set.
 * @property {string} finalAnswer Typed as --final-answer; [] is empty.
 * @property {string[]} expected Lines the terminal must show.
 * @property {boolean} [noResult] True when no verdict or outcome may appear.
 */

/**
 * An answer that cannot be judged shows the engine's reason and no result.
 *
 * @param {string} id
 * @param {string} title
 * @param {string} correct
 * @param {string} finalAnswer
 * @param {string} reason
 * @returns {FinalAnswerCase}
 */
function invalidCase(id, title, correct, finalAnswer, reason) {
  return {
    id,
    title,
    correct,
    finalAnswer,
    expected: [`Invalid answer: ${reason}`],
    noResult: true,
  };
}

/** @type {Record<string, FinalAnswerCase[]>} */
const CASES = {
  "game results": [
    {
      id: "T1",
      title: "a correct answer is Correct and Won",
      correct: "1,3,9",
      finalAnswer: "1,3,9",
      expected: ["Verdict: Correct", "Outcome: Won"],
    },
    {
      id: "T2",
      title: "the order is ignored",
      correct: "1,3,9",
      finalAnswer: "9,1,3",
      expected: ["Verdict: Correct", "Outcome: Won"],
    },
    {
      id: "T3",
      title: "one missing item is Incorrect and Lost",
      correct: "1,3,9",
      finalAnswer: "1,3,8",
      expected: ["Verdict: Incorrect", "Outcome: Lost"],
    },
    {
      id: "T4",
      title: "a single correct item is Correct",
      correct: "1",
      finalAnswer: "1",
      expected: ["Verdict: Correct"],
    },
    {
      id: "T5",
      title: "a single incorrect item is Incorrect",
      correct: "1",
      finalAnswer: "2",
      expected: ["Verdict: Incorrect"],
    },
    {
      id: "W1",
      title: "the outcome of a correct answer is Won",
      correct: "1,3,9",
      finalAnswer: "1,3,9",
      expected: ["Outcome: Won"],
    },
    {
      id: "W2",
      title: "the outcome of an incorrect answer is Lost",
      correct: "1,3,9",
      finalAnswer: "1,3,8",
      expected: ["Outcome: Lost"],
    },
  ],
  "invalid input": [
    invalidCase(
      "I1",
      "a shorter answer",
      "1,3,9",
      "1,3",
      "size differs from the Final Answer Set",
    ),
    invalidCase(
      "I2",
      "a longer answer",
      "1,3,9",
      "1,3,9,5",
      "size differs from the Final Answer Set",
    ),
    invalidCase("I3", "an empty answer", "1,3,9", "[]", "empty answer"),
    invalidCase("I4", "a duplicate item", "1,3,9", "1,1,3", "duplicate item"),
    invalidCase(
      "I5",
      "a duplicate item, with more items",
      "1,3,9",
      "1,1,3,9",
      "duplicate item",
    ),
    invalidCase(
      "I6",
      "an empty answer to a single item",
      "1",
      "[]",
      "empty answer",
    ),
    invalidCase(
      "I8",
      "an item outside the Global Item Set",
      "1,3,9",
      "1,3,99",
      "item is not in the global item set",
    ),
    invalidCase(
      "I9",
      "the item check comes before the size check",
      "1,3,9",
      "99",
      "item is not in the global item set",
    ),
  ],
};

for (const [kind, cases] of Object.entries(CASES)) {
  test.describe(`final-answer: ${kind}`, () => {
    test.beforeEach(async ({ page }) => openTerminal(page));

    for (const finalAnswerCase of cases) {
      test(`${finalAnswerCase.id} ${finalAnswerCase.title}`, async ({
        page,
      }, testInfo) => {
        await judgeInTerminal(page, finalAnswerCase);
        await testInfo.attach(`${finalAnswerCase.id} evidence`, {
          body: await page.locator("#terminal").screenshot(),
          contentType: "image/png",
        });
      });
    }
  });
}

/**
 * @param {import("@playwright/test").Page} page
 * @param {FinalAnswerCase} finalAnswerCase
 */
async function judgeInTerminal(
  page,
  { correct, finalAnswer, expected, noResult },
) {
  const transcript = page.locator("#transcript");
  await typeLine(
    page,
    `judge --global ${GLOBAL_SIZE} --correct ${correct} --final-answer ${finalAnswer}`,
  );
  for (const line of expected) {
    await expect(transcript).toContainText(line);
  }
  if (noResult) {
    await expect(transcript).not.toContainText(NO_RESULT);
  }
}

test.describe("final-answer: play", () => {
  test("an invalid answer is asked again, then the match ends with one winner", async () => {
    const { stdout } = await runCli(
      ["play-final-answer", "--seed", "7", "--position", "1"],
      "1 1 2\n4 5 6\n",
    );
    expect(stdout).toContain(
      "Invalid final answer: duplicate item. Try again.",
    );
    expect(stdout).toContain("Player 1 answers 4 5 6: Eliminated");
    expect(countLines(stdout, /^Winner: player \d+$/)).toBe(1);
  });

  test("replaying a seed with its Final Answer Set wins", async () => {
    const first = await runCli(
      ["play-final-answer", "--seed", "21", "--position", "1"],
      "1 2 3\n",
    );
    const correct = first.stdout.match(/^Final Answer Set: (.+)$/m)[1];
    const second = await runCli(
      ["play-final-answer", "--seed", "21", "--position", "1"],
      `${correct}\n`,
    );
    expect(second.stdout).toContain(`Player 1 answers ${correct}: Winner`);
    expect(second.stdout).toContain("Winner: player 1");
  });
});

// The cases of a match (F): each one is a game of play-final-answer, with a
// seed in which the bots before you give an incorrect Final Answer. A first
// run reads the Final Answer Set, then the same seed is played again with the
// answer the case needs. The output is attached as the evidence.
const MATCH_SEED = "7";
const GLOBAL_ITEMS = 10;
// One answer of each size up to 3: the wrong sizes are asked again.
const ANY_SIZE = "1\n1 2\n1 2 3\n";
const LAST_PLAYER = /is the last player left and wins without answering/;

/**
 * @param {string[]} settings Options after the seed.
 * @param {string} answers Typed lines, each ending with a newline.
 * @returns {Promise<string>} What the game printed.
 */
async function playFinalAnswer(settings, answers) {
  const args = ["play-final-answer", "--seed", MATCH_SEED, ...settings];
  return (await runCli(args, answers)).stdout;
}

/**
 * The Final Answer Set of the game these settings play, and an incorrect
 * answer of the same size: its first item swapped for one outside it.
 *
 * @param {string[]} settings
 * @returns {Promise<{ correct: string, incorrect: string }>}
 */
async function answersOf(settings) {
  const set = (await playFinalAnswer(settings, ANY_SIZE))
    .match(/^Final Answer Set: (.+)$/m)[1]
    .split(" ");
  const outside = [...Array(GLOBAL_ITEMS).keys()]
    .map((index) => String(index + 1))
    .find((item) => !set.includes(item));
  return {
    correct: set.join(" "),
    incorrect: [outside, ...set.slice(1)].join(" "),
  };
}

/**
 * Attaches the output to the running test, named by its case ID.
 *
 * @param {string} stdout
 */
async function attachOutput(stdout) {
  const testInfo = test.info();
  const [id] = testInfo.title.split(" ");
  await testInfo.attach(`${id} evidence`, {
    body: stdout,
    contentType: "text/plain",
  });
}

const AT_1_OF_3 = ["--position", "1", "--players", "3"];
const AT_2_OF_3 = ["--position", "2", "--players", "3"];
const AT_1_OF_2 = ["--position", "1", "--players", "2"];
const SMALLEST = [
  ...AT_1_OF_2,
  ...["--global", "3", "--final-answer-set", "1", "--player-set", "1"],
];

test.describe("final-answer: match", () => {
  test("F2 a correct answer makes the only Winner and ends the match", async () => {
    const { correct } = await answersOf(AT_1_OF_3);
    const stdout = await playFinalAnswer(AT_1_OF_3, `${correct}\n`);
    expect(stdout).toContain(`Player 1 answers ${correct}: Winner`);
    expect(stdout).not.toContain("Player 2 answers");
    expect(countLines(stdout, /^Winner: player 1$/)).toBe(1);
    await attachOutput(stdout);
  });

  test("F3 an incorrect answer eliminates, and the match goes on", async () => {
    const { incorrect } = await answersOf(AT_1_OF_3);
    const stdout = await playFinalAnswer(AT_1_OF_3, `${incorrect}\n`);
    expect(stdout).toContain(`Player 1 answers ${incorrect}: Eliminated`);
    expect(stdout).toContain("Player 2 answers");
    await attachOutput(stdout);
  });

  test("F5 the last Active player wins without giving a Final Answer", async () => {
    const { incorrect } = await answersOf(AT_2_OF_3);
    const stdout = await playFinalAnswer(AT_2_OF_3, `${incorrect}\n`);
    expect(stdout).toMatch(/^Player 1 answers .+: Eliminated$/m);
    expect(stdout).toContain(`Player 2 answers ${incorrect}: Eliminated`);
    expect(stdout).toContain(
      "Player 3 is the last player left and wins without answering.",
    );
    expect(stdout).not.toContain("Player 3 answers");
    expect(countLines(stdout, /^Winner: player 3$/)).toBe(1);
    await attachOutput(stdout);
  });

  test("F6 with 2 players, one incorrect answer makes the other win", async () => {
    const { incorrect } = await answersOf(AT_1_OF_2);
    const stdout = await playFinalAnswer(AT_1_OF_2, `${incorrect}\n`);
    expect(stdout).toContain(`Player 1 answers ${incorrect}: Eliminated`);
    expect(stdout).toContain(
      "Player 2 is the last player left and wins without answering.",
    );
    expect(countLines(stdout, /^Winner: player 2$/)).toBe(1);
    await attachOutput(stdout);
  });

  test("F7 with 2 players, a correct answer leaves exactly one Winner", async () => {
    const { correct } = await answersOf(AT_1_OF_2);
    const stdout = await playFinalAnswer(AT_1_OF_2, `${correct}\n`);
    expect(stdout).toContain(`Player 1 answers ${correct}: Winner`);
    expect(stdout).not.toMatch(LAST_PLAYER);
    expect(countLines(stdout, /^Winner: player \d+$/)).toBe(1);
    await attachOutput(stdout);
  });

  test("F8 after an Eliminated player, a correct answer makes only that player the Winner", async () => {
    const { correct } = await answersOf(AT_2_OF_3);
    const stdout = await playFinalAnswer(AT_2_OF_3, `${correct}\n`);
    expect(stdout).toMatch(/^Player 1 answers .+: Eliminated$/m);
    expect(stdout).toContain(`Player 2 answers ${correct}: Winner`);
    expect(stdout).not.toMatch(LAST_PLAYER);
    expect(countLines(stdout, /^Winner: player \d+$/)).toBe(1);
    await attachOutput(stdout);
  });

  test("F9 in the smallest game, an incorrect answer makes the other win", async () => {
    const { correct } = await answersOf(SMALLEST);
    const incorrect = ["1", "2", "3"].find((item) => item !== correct);
    const stdout = await playFinalAnswer(SMALLEST, `${incorrect}\n`);
    expect(stdout).toContain("Global Item Set: 1 2 3");
    expect(stdout).toContain(`Player 1 answers ${incorrect}: Eliminated`);
    expect(stdout).toContain(
      "Player 2 is the last player left and wins without answering.",
    );
    await attachOutput(stdout);
  });

  test("F10 an invalid answer changes nothing, and no turn is kept", async () => {
    const stdout = await playFinalAnswer(
      AT_1_OF_3,
      "\n1 1 2\n1 2 99\n1 2\n4 5 6\n",
    );
    for (const reason of [
      "empty answer",
      "duplicate item",
      "item is not in the global item set",
      "size differs from the Final Answer Set",
    ]) {
      expect(stdout).toContain(`Invalid final answer: ${reason}. Try again.`);
    }
    expect(countLines(stdout, /^Player 1 answers /)).toBe(1);
    const lastRefusal = stdout.lastIndexOf("Try again.");
    expect(stdout.indexOf("Player 1 answers")).toBeGreaterThan(lastRefusal);
    await attachOutput(stdout);
  });
});
