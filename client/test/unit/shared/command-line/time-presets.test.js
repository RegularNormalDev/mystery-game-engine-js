import assert from "node:assert/strict";
import { describe, test } from "node:test";

import {
  TIME_PRESETS,
  describeTime,
  readTime,
} from "../../../../src/shared/command-line/time-presets.js";

describe("time presets", () => {
  test("go from no limit to the fastest", () => {
    assert.deepEqual(
      TIME_PRESETS.map(({ seconds }) => seconds),
      [undefined, 120, 60, 30, 15],
    );
  });

  test("each is described with its time", () => {
    assert.deepEqual(
      TIME_PRESETS.map(({ seconds }) => describeTime(seconds)),
      [
        "off · no limit",
        "slow · 2 minutes",
        "medium · 60 seconds",
        "fast · 30 seconds",
        "turbo · 15 seconds",
      ],
    );
  });

  test("other seconds are described as seconds", () => {
    assert.equal(describeTime(45), "45 seconds");
  });
});

describe("readTime", () => {
  test("reads a preset name in any letter case", () => {
    assert.equal(readTime("turn-time", "fast"), 30);
    assert.equal(readTime("turn-time", "Turbo"), 15);
    assert.equal(readTime("turn-time", "SLOW"), 120);
  });

  test("off is no limit", () => {
    assert.equal(readTime("turn-time", "off"), undefined);
  });

  test("reads whole seconds", () => {
    assert.equal(readTime("response-time", "45"), 45);
  });

  test("anything else is refused, naming the presets", () => {
    assert.throws(() => readTime("turn-time", "soon"), {
      message:
        '--turn-time expects off, slow, medium, fast, turbo or seconds, got "soon"',
    });
  });
});
