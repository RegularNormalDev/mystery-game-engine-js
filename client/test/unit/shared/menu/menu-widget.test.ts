import assert from "node:assert/strict";
import { describe, test } from "node:test";

import {
  BACK,
  EXIT,
  renderMenu,
  renderSettings,
  runMenu,
  runSettings,
} from "../../../../src/shared/menu/menu-widget.ts";
import { entryAt } from "../../../../src/shared/entry-at.ts";
import { FakeKeyTerminal } from "../../../support/fake-key-terminal.ts";
import type {
  Leave,
  Menu,
  SettingValues,
  SettingsScreen,
} from "../../../../src/shared/menu/menu-widget.ts";
import type { Key } from "../../../../src/shared/terminal/key-reader.ts";

type Choice = "first" | "second" | Leave;

const menu: Menu<Choice> = {
  title: "Pick one",
  items: [
    { label: "First", value: "first" },
    { label: "Second", value: "second" },
    { label: "Back", value: BACK },
  ],
};

const screen: SettingsScreen<"play" | Leave> = {
  title: "Settings",
  fields: [
    { name: "players", label: "Players", min: 0 },
    { name: "global", label: "Global Item Set", min: 0 },
    { name: "seed", label: "Seed", min: 1, optional: true },
  ],
  actions: [
    { label: "Play", value: "play" },
    { label: "Back", value: BACK },
  ],
  values: { players: 4, global: 10, seed: undefined },
};

describe("renderMenu", () => {
  test("marks the selected item and shows the keys", () => {
    const lines = renderMenu(menu, 1);
    assert.ok(lines.includes("  First"));
    assert.ok(lines.includes("> Second"));
    assert.equal(lines[0], "Pick one");
    assert.match(entryAt(lines, lines.length - 1), /Up\/Down.*Enter.*Esc/);
  });
});

describe("renderMenu with details", () => {
  test("a blank line parts the title from the details", () => {
    const lines = renderMenu({ ...menu, details: ["About it."] }, 0);
    assert.deepEqual(lines.slice(0, 4), ["Pick one", "", "About it.", ""]);
  });
});

describe("renderMenu with hints", () => {
  const hinted: Menu<Choice> = {
    title: "Pick one",
    items: [
      { label: "First", value: "first", hint: "The first one." },
      { label: "Second", value: "second", hint: "The second one." },
      { label: "Back", value: BACK },
    ],
  };

  test("shows only the hint of the selected item, under the items", () => {
    const lines = renderMenu(hinted, 1);
    assert.ok(lines.includes("The second one."));
    assert.ok(!lines.includes("The first one."));
    assert.ok(lines.indexOf("The second one.") > lines.indexOf("  Back"));
    assert.match(entryAt(lines, lines.length - 1), /Up\/Down/);
  });

  test("an item without a hint adds no line", () => {
    assert.deepEqual(renderMenu(hinted, 2), renderMenu(menu, 2));
  });

  test("the hint follows the selection as Down moves it", async () => {
    const terminal = new FakeKeyTerminal(["down", "enter"]);
    await runMenu(terminal, hinted);
    assert.ok(entryAt(terminal.frames, 0).includes("The first one."));
    assert.ok(entryAt(terminal.frames, 1).includes("The second one."));
  });
});

describe("runMenu", () => {
  test("Enter chooses the selected item", async () => {
    const terminal = new FakeKeyTerminal(["down", "enter"]);
    assert.equal(await runMenu(terminal, menu), "second");
  });

  test("the selection wraps at both ends", async () => {
    const up = new FakeKeyTerminal(["up", "enter"]);
    assert.equal(await runMenu(up, menu), BACK);
    const down = new FakeKeyTerminal(["down", "down", "down", "enter"]);
    assert.equal(await runMenu(down, menu), "first");
  });

  test("Escape and Backspace go back, Ctrl+C and end of input exit", async () => {
    assert.equal(await runMenu(new FakeKeyTerminal(["escape"]), menu), BACK);
    assert.equal(await runMenu(new FakeKeyTerminal(["backspace"]), menu), BACK);
    assert.equal(await runMenu(new FakeKeyTerminal(["interrupt"]), menu), EXIT);
    assert.equal(await runMenu(new FakeKeyTerminal([]), menu), EXIT);
  });

  test("other keys change nothing", async () => {
    const terminal = new FakeKeyTerminal(["x", "left", "enter"]);
    assert.equal(await runMenu(terminal, menu), "first");
  });
});

describe("renderSettings", () => {
  test("lines up the values and shows random for no seed", () => {
    const lines = renderSettings(screen, {
      row: 0,
      typing: false,
      values: screen.values,
    });
    assert.ok(lines.includes("> Players          < 4 >"));
    assert.ok(lines.includes("  Global Item Set  10"));
    assert.ok(lines.includes("  Seed             random"));
    assert.ok(lines.includes("  Play"));
  });

  test("a blank line sets each action apart from what is above it", () => {
    const lines = renderSettings(screen, {
      row: 4,
      typing: false,
      values: screen.values,
    });
    assert.deepEqual(lines.slice(0, 9), [
      "Settings",
      "",
      "  Players          4",
      "  Global Item Set  10",
      "  Seed             random",
      "",
      "  Play",
      "",
      "> Back",
    ]);
  });
});

describe("renderSettings with hints", () => {
  const hinted = {
    ...screen,
    fields: [
      { ...entryAt(screen.fields, 0), hint: "You and the bots." },
      { ...entryAt(screen.fields, 1), hint: "Items of the game." },
      entryAt(screen.fields, 2),
    ],
  };
  const at = (row: number) =>
    renderSettings(hinted, { row, typing: false, values: screen.values });

  test("shows the hint of the selected setting, under the rows", () => {
    const lines = at(1);
    assert.ok(lines.includes("Items of the game."));
    assert.ok(!lines.includes("You and the bots."));
    assert.ok(lines.indexOf("Items of the game.") > lines.indexOf("  Back"));
    assert.match(entryAt(lines, lines.length - 1), /Up\/Down/);
  });

  test("a setting without a hint, or an action, adds no line", () => {
    const plain = (row: number) =>
      renderSettings(screen, { row, typing: false, values: screen.values });
    assert.deepEqual(at(2), plain(2));
    assert.deepEqual(at(3), plain(3));
  });

  test("the hint follows the selection as Down moves it", async () => {
    const terminal = new FakeKeyTerminal(["down", "escape"]);
    await runSettings(terminal, hinted);
    assert.ok(entryAt(terminal.frames, 0).includes("You and the bots."));
    assert.ok(entryAt(terminal.frames, 1).includes("Items of the game."));
  });
});

describe("runSettings", () => {
  test("Left and Right change the selected value by one", async () => {
    const terminal = new FakeKeyTerminal(["right", "right", "left", "escape"]);
    const result = await runSettings(terminal, screen);
    assert.equal(result.values.players, 5);
    assert.equal(result.outcome, BACK);
  });

  test("a value never goes below its minimum", async () => {
    const keys = ["left", "left", "left", "left", "left", "left", "escape"];
    const result = await runSettings(new FakeKeyTerminal(keys), screen);
    assert.equal(result.values.players, 0);
  });

  test("typed digits set the value, Backspace removes the last one", async () => {
    const keys = ["1", "2", "3", "backspace", "escape"];
    const result = await runSettings(new FakeKeyTerminal(keys), screen);
    assert.equal(result.values.players, 12);
  });

  test("Down, Up and Enter move between settings", async () => {
    const keys = ["down", "5", "up", "right", "enter", "6", "escape"];
    const result = await runSettings(new FakeKeyTerminal(keys), screen);
    assert.equal(result.values.global, 6);
    assert.equal(result.values.players, 5);
  });

  test("an optional value goes back to random below its minimum", async () => {
    const keys = ["down", "down", "right", "right", "left", "left", "escape"];
    const result = await runSettings(new FakeKeyTerminal(keys), screen);
    assert.equal(result.values.seed, undefined);
  });

  test("Enter on an action returns it with the values", async () => {
    const keys = ["right", "down", "down", "down", "enter"];
    const result = await runSettings(new FakeKeyTerminal(keys), screen);
    assert.equal(result.outcome, "play");
    assert.equal(result.values.players, 5);
  });

  test("does not change the values it was given", async () => {
    await runSettings(new FakeKeyTerminal(["right", "escape"]), screen);
    assert.equal(screen.values.players, 4);
  });

  test("Ctrl+C exits", async () => {
    const result = await runSettings(
      new FakeKeyTerminal(["interrupt"]),
      screen,
    );
    assert.equal(result.outcome, EXIT);
  });
});

describe("a setting with choices", () => {
  const speed = {
    name: "speed",
    label: "Speed",
    min: 0,
    choices: [undefined, 2, 1],
    describe: (value: number | undefined) =>
      value === undefined ? "Off" : `Level ${value}`,
  };
  // The other setting never goes above speed.
  const cap = {
    name: "cap",
    label: "Cap",
    min: 0,
    settle: (values: SettingValues) => ({
      ...values,
      speed: Math.max(Number(values.speed ?? 0), Number(values.cap)),
    }),
  };
  const choiceScreen = {
    title: "Settings",
    fields: [speed, cap],
    actions: [{ label: "Back", value: BACK }],
    values: { speed: undefined, cap: 0 },
  };
  const run = (keys: readonly Key[]) =>
    runSettings(new FakeKeyTerminal([...keys, "escape"]), choiceScreen);

  test("Left and Right step through the choices and stop at the ends", async () => {
    assert.equal((await run(["right"])).values.speed, 2);
    assert.equal((await run(["right", "right", "right"])).values.speed, 1);
    assert.equal(
      (await run(["right", "left", "left"])).values.speed,
      undefined,
    );
  });

  test("digits do not change it", async () => {
    assert.equal((await run(["5", "backspace"])).values.speed, undefined);
  });

  test("its value is shown in its own words", () => {
    const lines = renderSettings(choiceScreen, {
      row: 0,
      typing: false,
      values: { speed: 2, cap: 0 },
    });
    assert.ok(lines.includes("> Speed  < Level 2 >"));
  });

  test("a change settles the settings linked to it", async () => {
    const { values } = await run(["down", "right", "right", "right"]);
    assert.deepEqual(values, { speed: 3, cap: 3 });
  });
});
