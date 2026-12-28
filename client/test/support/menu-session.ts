// What a menu session gives a flow screen in tests: the seed of the engine,
// and a clock that stands still.
import { FakeClock } from "./fake-clock.ts";
import { NO_ANIMATION } from "../../src/shared/view/animation.ts";
import type { CommandContext } from "../../src/program/commands.js";
import type { KeyTerminal } from "../../src/shared/terminal/key-terminal.ts";

export function makeContext(
  seed: number,
  terminal: KeyTerminal,
): CommandContext {
  return {
    terminal,
    seed,
    debugLog: () => {},
    now: new FakeClock().now,
    animation: NO_ANIMATION,
  };
}
