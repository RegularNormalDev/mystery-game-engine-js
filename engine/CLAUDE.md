# engine/CLAUDE.md

## Context

The core of the mystery game, in plain JavaScript (no TypeScript, since the code base is small), on Node 22 with ES modules. The domain has no I/O, UI or logging. The root `CLAUDE.md` sets the build order and git flow.

## Modules

One module per prototype module, with the same name. Files about the same concept share a folder, as in the prototype (D109). Read `prototype/vocabulary.md` before naming anything. Each file appears only when its interaction introduces it.

| Module                       | Source (in `src/`)             | Tests (in `test/`)                  | Introduced in             |
| ---------------------------- | ------------------------------ | ----------------------------------- | ------------------------- |
| `action: final-answer`       | `action/final-answer.js`       | `action/final-answer.test.js`       | Delivery 1, interaction 1 |
| `randomness`                 | `randomness/randomness.js`     | `randomness/randomness.test.js`     | Delivery 1, interaction 2 |
| `item: item-collection`      | `item/item-collection.js`      | `item/item-collection.test.js`      | Delivery 2, interaction 1 |
| `action: guessing-response`  | `action/guessing-response.js`  | `action/guessing-response.test.js`  | Delivery 2, interaction 2 |
| `action: action`             | `action/action.js`             | `action/action.test.js`             | Delivery 3, interaction 1 |
| `action: guess`              | `action/guess.js`              | `action/guess.test.js`              | Delivery 3, interaction 2 |
| `item: item-distribution`    | `item/item-distribution.js`    | `item/item-distribution.test.js`    | Delivery 3, interaction 4 |
| `turn: sub-turn`             | `turn/sub-turn.js`             | `turn/sub-turn.test.js`             | Delivery 3, interaction 4 |
| `match`                      | `match/match.js`               | `match/match.test.js`               | Delivery 4, interaction 2 |
| `turn: turn`                 | `turn/turn.js`                 | `turn/turn.test.js`                 | Delivery 4, interaction 2 |
| `turn: main-turn`            | `turn/main-turn.js`            | `turn/main-turn.test.js`            | Delivery 4, interaction 2 |
| `turn: sequential-main-turn` | `turn/sequential-main-turn.js` | `turn/sequential-main-turn.test.js` | Delivery 4, interaction 2 |
| `game: game-settings`        | `game/game-settings.js`        | `game/game-settings.test.js`        | Delivery 4, interaction 3 |
| `game: game-session`         | `game/game-session.js`         | `game/game-session.test.js`         | Delivery 4, interaction 3 |
| `bot`                        | `bot/bot.js`                   | `bot/bot.test.js`                   | Delivery 4, interaction 4 |
| `scale-run`                  | `scale-run/scale-run.js`       | `scale-run/scale-run.test.js`       | Delivery 4, interaction 4 |

The two configs of deliveries 1 to 4 (`isolated-config`, `connected-config`) were removed in delivery 4, interaction 4: `game-session` and `scale-run` took their place (D98, D108).

## Folders

`src/` and `test/` use the same folders. `src/index.js`, the public entry, stays at the top.

| Folder        | What goes in it                                                                                                                                                                                                 |
| ------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `game/`       | What a client uses: `game-settings` (the blocks a client chooses, and which are refused; the only file that names the main actions and the turn type of the Engine) and `game-session` (the one stateful shell) |
| `item/`       | The sets: `item-collection` (what a set is) and `item-distribution` (the set sizes, and which items each set gets)                                                                                              |
| `action/`     | `action` (the blueprint every action follows) and one file per kind of action: `final-answer`, `guess`, `guessing-response`                                                                                     |
| `turn/`       | The rules of turns: `turn` (the blueprint every turn type follows), `main-turn` (one main action of any kind), `sequential-main-turn` ("I go, you go") and `sub-turn` (the chained actions after a main action) |
| `match/`      | Only the match: its players, its played turns and what each player sees                                                                                                                                         |
| `randomness/` | Every random choice of the game (D101)                                                                                                                                                                          |
| `bot/`        | Only the bot: the move of a player that the Engine plays. Custom bots can go here later                                                                                                                         |
| `scale-run/`  | Only for testing: the same game, played once for each combination of sizes                                                                                                                                      |
| `shared/`     | JavaScript helpers that are not modules of the prototype: `verdict`, `player-status`, `hidden` (what a player sees instead of what they may not know) and `copy` (`copyOf`, the copies of D64)                  |

A file in `action/` imports `action.js`, `item/`, `randomness/`, `shared/` and other action files, never `match/`, `turn/`, `game/` or `bot/`. `match/` imports code from `action/`, `item/`, `randomness/`, `shared/` and `turn/sub-turn.js` (for the view of an open sub turn), never from the rest of `turn/`. No file in `match/`, `turn/`, `bot/`, `game/game-session.js` or `scale-run/` names an action kind or a turn type outside a JSDoc example: each kind carries its own functions (D82), and `game/game-settings.js` names them. `game/game-session.js` is the top of the Engine: only `scale-run/`, a client for testing, imports it.

Test helpers live in `test/support/`.

Code that several modules need lives in a small file named after its domain concept, such as `src/shared/verdict.js`.

## Public API

The engine is a Node library named `mystery-game-engine`. Its only entry is `src/index.js`, set in the `exports` field of `package.json`, so clients cannot import internal files.

- Clients (such as `client/`) import from `"mystery-game-engine"` only.
- `src/index.js` re-exports only what a client uses. The door is `game-settings` and `game-session` (D86): `completeGame`, `setSizesOf`, `validateGameSettings`, `startGameSession`, `sendMove`, `viewFor` and `positionOfPlayer`, with `createTimeLimits` for the time block. `validateSeed` (from `randomness`) checks a seed before the game starts, as `validateGameSettings` checks the settings. The match, the turns, the sub turn and the bot are internal: a client plays only through a session.
- A client builds moves and reads views with the action kinds (`FinalAnswerAction`, `GuessAction`), `ResponseType`, `Hidden`, `PlayerStatus` and `FinalAnswerOutcome`. To add its own main action it has `ActionOrigin`, `InvalidMove` and `validateMainAction`.
- The evidence commands of the client call the rules of one action without a game: `evaluateFinalAnswer`, `outcomeOfFinalAnswer`, `InvalidFinalAnswer`, `matchingItems`, `allowedResponses`, `acceptResponse`, `InvalidResponse`, and the item sets (`buildGlobalItemSet`, `createSubset`, `partitionItemSet`, `findSubset`, `SubsetKind`).
- `runScale` and `ReportStatus` (from `scale-run`) are for testing (D107), and so are `AlwaysLowest` and `AlwaysHighest` (from `randomness`), the two fixed random states a test can give as the seed (D116). `isInvalid` from `verdict` is public, so a client can tell that the engine rejected an input.
- Adding or removing an export is a deliberate API change: update `test/index.test.js` in the same commit.

## From pseudocode to JavaScript

- Keep the pseudocode's names, in camelCase for functions and PascalCase for records and errors.
- `InvalidMove` is the generic error about a move, an `Error` subclass with a `reason` property (D92). `InvalidFinalAnswer`, `InvalidGuess`, `InvalidResponse`, `InvalidMainAction` and `InvalidActor` extend it. `game-session` catches only `InvalidMove`; any other error is a mistake in the code, and is never hidden.
- An invalid input that is not a move (settings, sizes, a kind written by a client, an unknown player ID) returns `invalid(reason)` from `shared/verdict.js`.
- An action kind is a frozen object that carries its own functions (`acceptMainMove`, `outcomeOf`, `statusAfter`, `outcomeSeenBy` and `randomMainMove`, with `canEndMatch`, for a main kind; `allowedMoves`, `acceptChainedMove`, `endsSubTurn` for a chained kind). So is a turn type (`positionsToAct`, `playMove`, `playOutOfTime`, `nextTurn`).
- An `assert` precondition throws an `Error`.
- Randomness is data (D111): a random state, a whole number from 1 to 2147483646, or `AlwaysLowest` / `AlwaysHighest` for tests. A random choice receives it and returns a `RandomChoice` `{ chosen, randomState }`; whoever makes the next choice uses the returned one. The match keeps it (`match.randomState`, D112), and a game starts from a seed (`startGameSession(settings, now, seed)`). `nextRandomInteger` (the "minimal standard" generator, D113) is the only function that makes a number.

## Functional core, imperative shell

The rules are pure functions over plain records (prototype D62). In JavaScript that means:

- A rule function never changes what it receives. It returns a new record, with spread and new arrays: `{ ...match, subTurn }`, `[...list, item]`. No `push`, `splice`, `sort`, `reverse` or property assignment on anything it received. A record it builds itself may be filled in before it is returned.
- A move gives a new match or sub turn, and the caller goes on with the returned one (D63). The record of a match is `MatchState` (D120): a match at one moment, which never changes, so "a new match" means its next state. Functions and values keep the name `match`. Do not call it a game state or a snapshot (see `prototype/vocabulary.md`). An invalid move throws before anything is built, so a match is never half changed, and a move can be tried without spoiling the match.
- Copies (D64): what a player gets, such as a `PlayerView`, shares nothing with the match, so a player cannot change it. Records that a move does not change may be shared between the old and the new match, because nothing changes them. Freezing them against hacking is left out for now.
- Order (D65): a list keeps the order in which it was made, because a random number picks a place in the list, not an item. Order only does not matter when items are compared.
- Every function is pure, also the ones that make a random choice: they receive the random state and return the next one (D63, D111). Every random choice is made in `randomness` (D101): the other modules say what to choose from, and pass the random state on. No clock (the current time is passed in), no I/O, no module-level state.
- Only the shell keeps state: `GameSession` (`game/game-session.js`). The session is changed only in `replaceMatch`. A copy of a session (`copyOf`) goes on exactly like the original (cases C1 to C3, `test/game/game-session-copies.test.js`). The bots act inside it (`playForBots`), and `scale-run` is one more client of it. The client keeps no match of its own.
- `copyOf` (`shared/copy.js`) makes the copies a client gets: `structuredClone` cannot copy an action kind or a turn type, which hold functions. A copy keeps them as they are, because a move names a kind by its identity: any record that holds a function is kept, frozen or not, so a client's kind works without `Object.freeze`. Every other record is copied even when it is frozen, because `Object.freeze` is shallow and the lists inside can still change.
- Tests: every function that returns a new match or sub turn has a `U` case. It keeps a `copyOf` the match or sub turn passed in (`src/shared/copy.js`, the copies of D64) before the call, and `deepEqual`s it after, as the cases say: "in the match passed in, …".
- To check purity by hand: `grep -rnE "\.push\(|\.(status|currentPosition|subTurn) =[^=]" engine/src/match engine/src/turn engine/src/bot engine/src/scale-run engine/src/game/game-settings.js` finds nothing, and `grep -nE "session\.[a-zA-Z]+ =[^=]" engine/src/game/game-session.js` finds only the two lines of `replaceMatch`.

## Code style

- Functions: 4-20 lines. Split if longer.
- Files: under 500 lines. Split by responsibility.
- One thing per function, one responsibility per module (SRP).
- Names: specific and unique. Avoid `data`, `handler`, `Manager`. Prefer names that return <5 grep hits in the codebase.
- Types: explicit, with JSDoc on every exported function and record. No `any`, no untyped `Object`, no untyped functions.
- No code duplication. Extract shared logic into a function or module.
- Early returns over nested ifs. Max 2 levels of indentation.
- Exception messages include the offending value and the expected shape, and keep the reason text of the pseudocode.

## Comments

- Keep your own comments. Don't strip them on refactor: they carry intent and provenance.
- Write WHY, not WHAT. Skip `// increment counter` above `i++`.
- Docstrings on public functions: intent plus one usage example.
- Reference issue numbers or commit SHAs when a line exists because of a specific bug or upstream constraint.

## Tests

- Tests run with a single command, from `engine/`: `npm test` (the built-in `node:test` runner).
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
