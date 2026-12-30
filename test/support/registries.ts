// Registries for the cases of a game that comes back
// (prototype/deliverable5/interaction4/game/game-settings).
import { engineRegistry } from "../../src/game/game-settings.ts";
import type { MainActionKind } from "../../src/action/action.ts";
import type { Registry } from "../../src/game/game-settings.ts";

/** The registry of the Engine, with these main actions of a client added. */
export function registryWith(...added: readonly MainActionKind[]): Registry {
  const registry = engineRegistry();
  return { ...registry, mainActions: [...registry.mainActions, ...added] };
}
