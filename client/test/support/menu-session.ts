// What a menu session gives a flow screen in tests: the seed of the engine,
// and a clock that stands still.
import { FakeClock } from "./fake-clock.ts";
import { NO_ANIMATION } from "../../src/shared/view/animation.ts";
import type { RandomState } from "mystery-game-engine";
import type { CommandContext, Terminal } from "../../src/program/commands.ts";

export function makeContext(
  seed: RandomState,
  terminal: Terminal,
): CommandContext {
  return {
    terminal,
    seed,
    debugLog: () => {},
    now: new FakeClock().now,
    animation: NO_ANIMATION,
  };
}
