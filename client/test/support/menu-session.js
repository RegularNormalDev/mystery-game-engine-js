// What a menu session gives a flow screen in tests: the seed of the engine,
// and a clock that stands still.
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
    seed,
    debugLog: () => {},
    now: new FakeClock().now,
    animation: NO_ANIMATION,
  };
}
