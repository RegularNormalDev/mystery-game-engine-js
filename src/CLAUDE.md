# src/CLAUDE.md

## Context

The core of the mystery game, in TypeScript, on Node 22 with ES modules. The domain has no I/O, UI or logging. These rules are for `src/` and `test/`. The root `CLAUDE.md` sets the build order and git flow.

TypeScript fits the functional core: `readonly` records let the compiler reject a rule that changes what it receives, and unions say exactly which shapes a value can have.

## Modules

One module per prototype module, with the same name. Files about the same concept share a folder, as in the prototype (D109). Read `prototype/vocabulary.md` before naming anything. Each file appears only when its interaction introduces it.

| Module                       | Source (in `src/`)             | Tests (in `test/`)                  | Introduced in             |
| ---------------------------- | ------------------------------ | ----------------------------------- | ------------------------- |
| `action: final-answer`       | `action/final-answer.ts`       | `action/final-answer.test.ts`       | Delivery 1, interaction 1 |
| `randomness`                 | `randomness/randomness.ts`     | `randomness/randomness.test.ts`     | Delivery 1, interaction 2 |
| `item: item-collection`      | `item/item-collection.ts`      | `item/item-collection.test.ts`      | Delivery 2, interaction 1 |
| `action: guessing-response`  | `action/guessing-response.ts`  | `action/guessing-response.test.ts`  | Delivery 2, interaction 2 |
| `action: action`             | `action/action.ts`             | `action/action.test.ts`             | Delivery 3, interaction 1 |
| `action: guess`              | `action/guess.ts`              | `action/guess.test.ts`              | Delivery 3, interaction 2 |
| `item: item-distribution`    | `item/item-distribution.ts`    | `item/item-distribution.test.ts`    | Delivery 3, interaction 4 |
| `turn: sub-turn`             | `turn/sub-turn.ts`             | `turn/sub-turn.test.ts`             | Delivery 3, interaction 4 |
| `match`                      | `match/match.ts`               | `match/match.test.ts`               | Delivery 4, interaction 2 |
| `turn: turn`                 | `turn/turn.ts`                 | `turn/turn.test.ts`                 | Delivery 4, interaction 2 |
| `turn: main-turn`            | `turn/main-turn.ts`            | `turn/main-turn.test.ts`            | Delivery 4, interaction 2 |
| `turn: sequential-main-turn` | `turn/sequential-main-turn.ts` | `turn/sequential-main-turn.test.ts` | Delivery 4, interaction 2 |
| `game: game-settings`        | `game/game-settings.ts`        | `game/game-settings.test.ts`        | Delivery 4, interaction 3 |
| `game: game-session`         | `game/game-session.ts`         | `game/game-session.test.ts`         | Delivery 4, interaction 3 |
| `game: snapshot`             | `game/snapshot.ts`             | `game/snapshot.test.ts`             | Delivery 5, interaction 2 |
| `replay: replay-log`         | `replay/replay-log.ts`         | `replay/replay-log.test.ts`         | Delivery 5, interaction 4 |
| `replay: replay`             | `replay/replay.ts`             | `replay/replay.test.ts`             | Delivery 5, interaction 4 |
| `bot`                        | `bot/bot.ts`                   | `bot/bot.test.ts`                   | Delivery 4, interaction 4 |
| `scale-run`                  | `scale-run/scale-run.ts`       | `scale-run/scale-run.test.ts`       | Delivery 4, interaction 4 |

The two configs of deliveries 1 to 4 (`isolated-config`, `connected-config`) were removed in delivery 4, interaction 4: `game-session` and `scale-run` took their place (D98, D108).

## Folders

`src/` and `test/` use the same folders. `src/index.ts`, the public entry, stays at the top.

| Folder        | What goes in it                                                                                                                                                                                                                                                                                                                                                                                                                      |
| ------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `game/`       | What a client uses: `game-settings` (the blocks a client chooses, and which are refused; the only file that names the main actions and the turn type of the Engine), `game-session` (the one stateful shell), two files with pure functions of `game-session`, because of its size: `session-view` (what can be read from a session) and `seats` (who plays each position), and `snapshot` (a session as plain data, and back; pure) |
| `item/`       | The sets: `item-collection` (what a set is) and `item-distribution` (the set sizes, and which items each set gets)                                                                                                                                                                                                                                                                                                                   |
| `action/`     | `action` (the blueprint every action follows) and one file per kind of action: `final-answer`, `guess`, `guessing-response`                                                                                                                                                                                                                                                                                                          |
| `turn/`       | The rules of turns: `turn` (the blueprint every turn type follows), `main-turn` (one main action of any kind), `sequential-main-turn` ("I go, you go") and `sub-turn` (the chained actions after a main action)                                                                                                                                                                                                                      |
| `match/`      | Only the match: its players, its played turns and what each player sees                                                                                                                                                                                                                                                                                                                                                              |
| `randomness/` | Every random choice of the game (D101), and `sha256`, the hash behind it                                                                                                                                                                                                                                                                                                                                                             |
| `bot/`        | Only the bot: the move of a player that the Engine plays. Custom bots can go here later                                                                                                                                                                                                                                                                                                                                              |
| `replay/`     | `replay-log` (what is needed to play a game again; pure, and `game-session` writes it) and `replay` (plays a log again, through a session of its own)                                                                                                                                                                                                                                                                                |
| `scale-run/`  | Only for testing: the same game, played once for each combination of sizes                                                                                                                                                                                                                                                                                                                                                           |
| `shared/`     | Helpers that are not modules of the prototype: `verdict`, `player-status`, `hidden` (what a player sees instead of what they may not know) `copy` (`copyOf`, the copies of D64) and `same-data` (comparing plain data)                                                                                                                                                                                                               |

A file in `action/` imports `action.ts`, `item/`, `randomness/`, `shared/` and other action files, never `match/`, `turn/`, `game/` or `bot/`. `match/` imports code from `action/`, `item/`, `randomness/`, `shared/` and `turn/sub-turn.ts` (for the view of an open sub turn), never from the rest of `turn/`. No file in `match/`, `turn/`, `bot/`, `game/game-session.ts` or `scale-run/` names an action kind or a turn type outside a JSDoc example: each kind carries its own functions (D82), and `game/game-settings.ts` names them. `game/game-session.ts` is the top of the Engine: only `replay/replay.ts` and `scale-run/`, which play through a session like a client, import it. `game-session` uses `replay/replay-log.ts`, and never `replay/replay.ts`. `seats`, `session-view` and `snapshot` import only types from it.

Test helpers live in `test/support/`.

Code that several modules need lives in a small file named after its domain concept, such as `src/shared/verdict.ts`.

## Public API

The engine is a Node library named `mystery-game-engine`. Its only entry is `src/index.ts`, set in the `exports` field of `package.json`, so clients cannot import internal files.

- Clients (such as `mystery-game-client-demo-js`) import from `"mystery-game-engine"` only.
- `src/index.ts` re-exports only what a client uses. The door is `game-settings` and `game-session` (D86): `completeGame`, `setSizesOf`, `validateGameSettings`, `startGameSession`, `sendMove`, `viewFor` and `positionOfPlayer`, with `createTimeLimits` for the time block. The time without a player who asks: `tick`, `pause` and `resume`. Who plays each seat: `markAway`, `markPresent`, `replaceWithBot` and `reclaimSeat`, with `SeatState` to read a view. A saved game: `exportSession` and `restoreSession`, with `engineRegistry` and `validateRegistry` for what its names mean; the functions of `snapshot` stay internal. A replay: `exportLog`, `replay` and `sessionAfterEvent`, with `EventType` to read a log. `validateSeed` (from `randomness`) checks a seed before the game starts, as `validateGameSettings` checks the settings. The match, the turns, the sub turn and the bot are internal: a client plays only through a session.
- A client builds moves and reads views with the action kinds (`FinalAnswerAction`, `GuessAction`), `ResponseType`, `Hidden`, `PlayerStatus`, `FinalAnswerCorrectness` and `FinalAnswerOutcome`. To add its own main action it has `ActionOrigin`, `InvalidMove` and `validateMainAction`.
- The evidence commands of the client call the rules of one action without a game: `evaluateFinalAnswer`, `outcomeOfFinalAnswer`, `InvalidFinalAnswer`, `matchingItems`, `allowedResponses`, `acceptResponse`, `InvalidResponse`, and the item sets (`buildGlobalItemSet`, `createSubset`, `partitionItemSet`, `findSubset`, `SubsetKind`).
- `runScale` and `ReportStatus` (from `scale-run`) are for testing (D107), and so are `AlwaysLowest` and `AlwaysHighest` (from `randomness`), the two fixed random states a test can give as the seed (D116). `isInvalid` from `verdict` is public, so a client can tell that the engine rejected an input.
- Adding or removing an export is a deliberate API change: update `test/index.test.ts` in the same commit.

## From pseudocode to TypeScript

- Keep the pseudocode's names, in camelCase for functions and PascalCase for records and errors.
- A record is a `type` with `readonly` properties, and a list is a `readonly T[]`. A domain word gets its own name, even for a simple type: `type Item = number`.
- A fixed set of names is a frozen `as const` object, with a union type taken from it. Never an `enum`, which Node cannot run directly:

  ```ts
  export const PlayerStatus = Object.freeze({
    Active: "Active",
    Eliminated: "Eliminated",
    Winner: "Winner",
  } as const);
  export type Status = (typeof PlayerStatus)[keyof typeof PlayerStatus];
  ```

- A value with several shapes is a discriminated union, not one record with optional properties: `type Check = { readonly status: "Valid" } | Invalid`. A `switch` over a closed union handles every case, and its `default` assigns the value to `never`, so a new case does not compile until it is handled.
- `InvalidMove` is the generic error about a move, an `Error` subclass with a `reason` property (D92). `InvalidFinalAnswer`, `InvalidGuess`, `InvalidResponse`, `InvalidMainAction` and `InvalidActor` extend it. `game-session` catches only `InvalidMove`; any other error is a mistake in the code, and is never hidden.
- An invalid input that is not a move (settings, sizes, a kind written by a client, an unknown player ID) returns `invalid(reason)` from `shared/verdict.ts`.
- `ActionKind` is a union of a main kind and a chained kind, told apart by `origin`, and each has all of its own functions as required properties. The set of kinds itself stays open, because a client can add one: never `switch` over the kinds.
- An action kind is a frozen object that carries its `name` and its own functions (`acceptMainMove`, `outcomeOf`, `statusAfter`, `outcomeSeenBy` and `randomMainMove`, with `canEndMatch`, for a main kind; `allowedMoves`, `acceptChainedMove`, `endsSubTurn` for a chained kind). So is a turn type (`name`, `positionsToAct`, `playMove`, `playLostTurn`, `nextTurn`). In a saved game the name stands for the kind or the turn type, so it never changes (D134).
- What a kind defines, such as its move and its outcome, is `unknown` to the modules that do not look inside it. The kind narrows it with its own checks.
- An `assert` precondition throws an `Error`. A helper that checks one has an `asserts` return type, so the compiler knows what holds after it.
- Randomness is data (D111): a random state, `{ seed, counter }`, or `AlwaysLowest` / `AlwaysHighest` for tests. A random choice receives it and returns a `RandomChoice` `{ chosen, randomState }`; whoever makes the next choice uses the returned one. The match keeps it (`match.randomState`, D112), and a game starts from a seed (`startGameSession(settings, now, seed)`), a text of 64 characters. `nextRandomInteger` is the only function that makes a number: each one comes from a new SHA-256 hash of the seed and the counter (D121 to D123).
- SHA-256 is in `randomness/sha256.ts`, the pseudocode's `SHA256`, with no dependency. The engine also runs in a browser, where `node:crypto` does not exist and Web Crypto only answers with a promise. So no file in `src/` imports a `node:` module.

## Functional core, imperative shell

The rules are pure functions over plain records (prototype D62). In TypeScript that means:

- A rule function never changes what it receives. It returns a new record, with spread and new arrays: `{ ...match, subTurn }`, `[...list, item]`. No `push`, `splice`, `sort`, `reverse` or property assignment on anything it received. A record it builds itself may be filled in before it is returned.
- Types are the first guard: every parameter and result of a rule is `readonly`, lists included. A record a rule builds itself may be a local mutable value, and is returned as the `readonly` type. Only `GameSession` has properties without `readonly`: `match`, `remainingTime` and `actingSince`, which `replaceMatch` changes, `isPaused`, which only `stopTime` and `resume` change, `seats`, which only `changeSeat` replaces, and `log`, which only `addEvent` replaces.
- `readonly` is not enough alone. It covers one level, so the records inside must be `readonly` too; it is gone at run time; and TypeScript lets a `readonly` record be passed where a mutable one is expected. So the copies, the `U` cases and the check by hand below stay.
- A move gives a new match or sub turn, and the caller goes on with the returned one (D63). The record of a match is `MatchState` (D120): a match at one moment, which never changes, so "a new match" means its next state. Functions and values keep the name `match`. Do not call it a game state or a snapshot (see `prototype/vocabulary.md`): a `Snapshot` is a saved game. An invalid move throws before anything is built, so a match is never half changed, and a move can be tried without spoiling the match.
- Copies (D64): what a player gets, such as a `PlayerView`, shares nothing with the match, so a player cannot change it. Records that a move does not change may be shared between the old and the new match, because nothing changes them. Freezing them against hacking is left out for now.
- Order (D65): a list keeps the order in which it was made, because a random number picks a place in the list, not an item. Order only does not matter when items are compared.
- Every function is pure, also the ones that make a random choice: they receive the random state and return the next one (D63, D111). Every random choice is made in `randomness` (D101): the other modules say what to choose from, and pass the random state on. No clock (the current time is passed in), no I/O, no module-level state.
- Only the shell keeps state: `GameSession` (`game/game-session.ts`). The match is replaced only in `replaceMatch`, and only `stopTime`, `resume`, `changeSeat` and `addEvent` change the session too. `replay` keeps no state: it makes the calls of a client on a session that it has started. A copy of a session (`copyOf`) goes on exactly like the original (cases C1 to C3, `test/game/game-session-copies.test.ts`), and so do one that was saved and brought back (cases E9, E10 and E14, `test/game/game-session-saving.test.ts`) and a replay (cases R7 and R8, `test/replay/replay.test.ts`). The bots act inside it, and so does the Engine for the players who are away (`playAutomatically`), and `scale-run` is one more client of it. The client keeps no match of its own.
- What comes from outside can leave out a field that is `null`. `restoreSession`, `replay` and `sessionAfterEvent` fill these fields in first (`snapshotWithNulls`, `logWithNulls`, `eventWithNulls`), so the rules only check for `null`. A new field of a snapshot or a log that can be `null` goes there too.
- The version of a log (`LogVersion`) goes up when the form of a log, the generator or any rule of the game changes, and the one of a snapshot (`SnapshotVersion`) when its form or the meaning of something in it changes (D136, D159). The prototype decides both numbers. Without it, an old game would be read in the wrong way, and nobody would notice.
- `copyOf` (`shared/copy.ts`) makes the copies a client gets: `structuredClone` cannot copy an action kind or a turn type, which hold functions. A copy keeps them as they are, because a move names a kind by its identity: any record that holds a function is kept, frozen or not, so a client's kind works without `Object.freeze`. Every other record is copied even when it is frozen, because `Object.freeze` is shallow and the lists inside can still change.
- Tests: every function that returns a new match or sub turn has a `U` case. It keeps a `copyOf` the match or sub turn passed in (`src/shared/copy.ts`, the copies of D64) before the call, and `deepEqual`s it after, as the cases say: "in the match passed in, …".
- To check purity by hand: `grep -rnE "\.push\(|\.(status|currentPosition|subTurn) =[^=]" src/match src/turn src/bot src/scale-run src/game/game-settings.ts src/game/snapshot.ts src/game/seats.ts src/game/session-view.ts src/replay` finds nothing, and `grep -nE "session\.[a-zA-Z]+ =[^=]" src/game/game-session.ts` finds only the three lines of `replaceMatch`, the two of `stopTime`, the two of `resume`, the one of `changeSeat` and the one of `addEvent`.

## Code style

- Functions: 4-20 lines. Split if longer.
- Files: under 500 lines. Split by responsibility.
- One thing per function, one responsibility per module (SRP).
- Names: specific and unique. Avoid `data`, `handler`, `Manager`. Prefer names that return <5 grep hits in the codebase.
- Types: explicit parameter and return types on every exported function. See "Types" below.
- No code duplication. Extract shared logic into a function or module.
- Early returns over nested ifs. Max 2 levels of indentation.
- Exception messages include the offending value and the expected shape, and keep the reason text of the pseudocode.

## Types

- No `any`, `object`, `Function` or `{}` as a type. Use the real type, or `unknown` when the value is not known yet.
- `unknown` is narrowed by a check before use: `typeof`, `Array.isArray`, `instanceof`, or a type guard (`value is Item`). A caught error is `unknown` too.
- No `!` (non-null assertion) and no `as` to silence the compiler. Change the type, or check the value. If `as` is the only way, one comment line says why it is safe. `as const` is fine, and `satisfies` checks a value against a type without widening it.
- No `@ts-ignore`. `@ts-expect-error` only in a test that gives a wrong input on purpose, with the reason.
- The compiler checks code, not clients: the public API still checks its input at run time, because a client can send anything.
- A type is declared in the module of its concept and exported from there. Import it with `import type`. The public entry also exports the types a client needs to name.
- Generics only where the type links an input to an output, as in `RandomChoice<T>` and `copyOf`.
- Only syntax that disappears when types are removed, because Node runs the `.ts` files directly: no `enum`, no `namespace` with values, no parameter properties (`constructor(readonly reason: string)`).

### Compiler

- Node 22.18 or later runs `.ts` files directly, so there is no build step and no output folder. Node does not check types: `tsc --noEmit` does.
- Imports name the real file, with its extension: `import { pickOneOf } from "../randomness/randomness.ts"`.
- `tsconfig.json` sets `strict`, `noUncheckedIndexedAccess` (an item read by index may be `undefined`), `exactOptionalPropertyTypes`, `verbatimModuleSyntax`, `erasableSyntaxOnly`, `allowImportingTsExtensions` and `noEmit`, with `module` and `moduleResolution` set to `nodenext`. Do not loosen one to make a file compile.

## Comments

- Keep your own comments. Don't strip them on refactor: they carry intent and provenance.
- Write WHY, not WHAT. Skip `// increment counter` above `i++`.
- JSDoc on exported functions and records: intent plus one usage example. `@param` and `@returns` only when they say more than the name and the type, and never with a type in braces.
- Reference issue numbers or commit SHAs when a line exists because of a specific bug or upstream constraint.

## Tests

- Tests run with a single command: `npm run test:engine` (the built-in `node:test` runner).
- Write the tests from the given / when / then table first, and start each test name with its case ID (`T1`, `W3`, `F6`).
- Group tests by kind, as the prototype does: game results, invalid input (`I`: an expected error or `Invalid` return) and precondition failures (`P`: an `assert` fails).
- Every new function gets a test. Bug fixes get a regression test.
- Mock external I/O (API, DB, filesystem) with named fake classes, not inline stubs.
- Tests are F.I.R.S.T: fast, independent, repeatable, self-validating, timely.

## Dependencies

- Inject dependencies through a parameter or constructor, not a global or an import. Domain modules may import each other where the pseudocode calls them.
- Wrap third-party libraries behind a thin interface owned by this project.

## Structure

- Follow the plain Node package layout: `src/` and `test/`, grouped as in "Folders".
- Prefer small focused modules over god files.

## Formatting

- Use `prettier`. Don't discuss style beyond that.
- The size, nesting and duplication rules above are enforced by ESLint and jscpd from the repository root, on every commit. See "Quality checks" in the root `CLAUDE.md`.

## Logging

- The domain does not log. Where logging is needed for debugging or observability, use structured JSON.
- Plain text only for user-facing CLI output.
