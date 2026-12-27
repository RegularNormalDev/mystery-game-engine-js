// What a menu session gives a flow screen in tests: a seeded random source,
// and a clock that stands still.
import { createRandomSource } from "../../src/shared/round/random-source.js";
import { FakeClock } from "./fake-clock.js";
import { NO_ANIMATION } from "../../src/shared/view/animation.js";

/**
 * @param {number} seed
 * @param {import("../../src/shared/terminal/key-terminal.js").KeyTerminal} terminal
 * @returns {import("../../src/program/commands.js").CommandContext}
 */
export function makeContext(seed, terminal) {
  return {
    terminal,
    randomInteger: createRandomSource(seed),
    debugLog: () => {},
    now: new FakeClock().now,
    animation: NO_ANIMATION,
  };
}
