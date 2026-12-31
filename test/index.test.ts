// The package entry is the engine's public API: what a client may use.
import assert from "node:assert/strict";
import { test } from "node:test";

import * as engine from "mystery-game-engine";

const publicApi = [
  "completeGame",
  "engineRegistry",
  "setSizesOf",
  "validateGameSettings",
  "validateRegistry",
  "exportLog",
  "exportSession",
  "EventType",
  "replay",
  "sessionAfterEvent",
  "markAway",
  "markPresent",
  "pause",
  "positionOfPlayer",
  "reclaimSeat",
  "replaceWithBot",
  "SeatState",
  "restoreSession",
  "resume",
  "sendMove",
  "startGameSession",
  "tick",
  "viewFor",
  "createTimeLimits",
  "PlayerStatus",
  "isInvalid",
  "FinalAnswerAction",
  "FinalAnswerCorrectness",
  "FinalAnswerOutcome",
  "InvalidFinalAnswer",
  "evaluateFinalAnswer",
  "outcomeOfFinalAnswer",
  "GuessAction",
  "Hidden",
  "InvalidResponse",
  "ResponseType",
  "acceptResponse",
  "allowedResponses",
  "matchingItems",
  "ActionOrigin",
  "InvalidMove",
  "validateMainAction",
  "SubsetKind",
  "createSubset",
  "findSubset",
  "partitionItemSet",
  "buildGlobalItemSet",
  "ReportStatus",
  "runScale",
  "AlwaysHighest",
  "AlwaysLowest",
  "validateSeed",
];

test("the package entry exports exactly the public API", () => {
  assert.deepEqual(Object.keys(engine).sort(), [...publicApi].sort());
});

test("engine internals are not reachable through the package", async () => {
  await assert.rejects(
    // @ts-expect-error -- the compiler does not find it either
    import("mystery-game-engine/src/item/item-collection.ts"),
    {
      code: "ERR_PACKAGE_PATH_NOT_EXPORTED",
    },
  );
});
