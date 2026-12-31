# mystery-game-engine-js

The mystery game as the Node library `mystery-game-engine`: TypeScript (ES modules) that Node 22.18 or later runs directly, no runtime dependencies, no I/O. It implements the pseudocode of [`mystery-game-prototype`](https://github.com/RegularNormalDev/mystery-game-prototype), linked in `prototype/`, one interaction at a time. The pseudocode is the source of truth for every rule. The words used here are those of `prototype/vocabulary.md`.

## The game in short

- The **Global Item Set** is the numbers from 1 to its size.
- A hidden **Final Answer Set** is drawn from it, and each player gets a **Player Set** from what is left. No two sets share an item.
- On a **main turn**, a player either makes a **guess** or gives a **Final Answer**.
- After a guess, the other players respond one at a time: show one matching item, or skip when they hold none. The round ends at the first shown item.
- A correct Final Answer wins. An incorrect one eliminates the player, and the last active player wins. An eliminated player still responds to guesses, through the engine.

## Layout

| Folder of `src/` | Contents                                                                                                                                                                        |
| ---------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `game/`          | What a client uses: `game-settings` (the blocks of a game), `game-session` (the one shell), `session-view` and `seats` (what can be read from it) and `snapshot` (a saved game) |
| `item/`          | Item sets and partitions, and the distribution of the items                                                                                                                     |
| `action/`        | What a player does: see "Actions"                                                                                                                                               |
| `turn/`          | The main turns of a match, and the sub turn of the responses to a main action                                                                                                   |
| `match/`         | The players, the played turns, and what each player may see                                                                                                                     |
| `randomness/`    | Every random choice                                                                                                                                                             |
| `bot/`           | The moves of a player that the engine plays                                                                                                                                     |
| `replay/`        | The replay log of a game, and playing it again                                                                                                                                  |
| `scale-run/`     | Only for testing: the same game, played with many sizes                                                                                                                         |
| `shared/`        | Small helpers: verdicts, player statuses, `Hidden`, copies                                                                                                                      |

`src/index.ts` is the only entry. Tests in `test/` use the same folders.

## Actions

An action is one step a player takes, and it takes exactly one allowed **move**.

| Action            | Folder                        | Origin  | Move             | Requires next              |
| ----------------- | ----------------------------- | ------- | ---------------- | -------------------------- |
| Guess             | `action/guess.ts`             | Main    | A list of items  | A response from each other |
| Final Answer      | `action/final-answer.ts`      | Main    | A list of items  | Nothing                    |
| Guessing response | `action/guessing-response.ts` | Chained | `Show` or `Skip` | Nothing                    |

A **main** action is picked by a player on their turn. A **chained** action is only asked for by another action.

### `action/action.ts`: what every action shares

It never looks inside a move, so a new kind of action needs no change here. A kind is a frozen object that carries its name and its own functions: `acceptMainMove`, `outcomeOf`, `statusAfter`, `outcomeSeenBy` and `randomMainMove` for a main kind, with `canEndMatch`; `allowedMoves`, `acceptChainedMove` and `endsSubTurn` for a chained one. A client can add its own main action to the settings: `validateMainAction` says whether it is complete, and its functions must be pure. A refused move throws an `InvalidMove`, or an error that extends it.

### `action/final-answer.ts`

The move must hold exactly the items of the Final Answer Set, in any order.

- `evaluateFinalAnswer(partition, answer)` returns `"Correct"` or `"Incorrect"`.
- `outcomeOfFinalAnswer(partition, answer)` returns `"Won"` or `"Lost"`.
- An answer that cannot be judged throws `InvalidFinalAnswer`: empty, repeated item, unknown item or a size that differs from the Final Answer Set. It eliminates nobody.
- Also exported: `FinalAnswerAction`, `FinalAnswerCorrectness`, `FinalAnswerOutcome`.

### `action/guess.ts`

A guess holds distinct global items, as many as the Final Answer Set. An invalid one throws `InvalidGuess`, and nobody is asked. The module never reads the hidden items.

- Only the guesser and the player who showed know the shown item; everyone else sees `"Hidden"`.
- An outcome is `{ guesserPosition, guess, skippedBy, shownBy, shownItem }`; the last two are `null` when everyone skipped.
- Exported: `GuessAction`, `Hidden`. Accepting a guess and building its outcome stay internal: a game does both.

### `action/guessing-response.ts`

A response is `{ type: "Show", item }` or `{ type: "Skip" }`.

- `matchingItems(partition, position, guess)`: the guessed items that player holds.
- `allowedResponses(matching)`: one `Show` per match, or only `Skip`.
- `acceptResponse(partition, position, guess, response)` returns the response or throws `InvalidResponse`.
- Also exported: `ResponseType`.

```js
import {
  SubsetKind,
  allowedResponses,
  createSubset,
  matchingItems,
  outcomeOfFinalAnswer,
  partitionItemSet,
} from "mystery-game-engine";

const items = [1, 2, 3, 4, 5, 6];
const partition = partitionItemSet(items, [
  createSubset(items, SubsetKind.FinalAnswerSet, [1, 2]),
  createSubset(items, SubsetKind.PlayerSet, [3, 4], 1),
]);

outcomeOfFinalAnswer(partition, [2, 1]); // "Won"
allowedResponses(matchingItems(partition, 1, [1, 4])); // [{ type: "Show", item: 4 }]
```

## Writing a client

Link this repository as a git submodule, here in `engine/`, and install it from there:

```json
{ "dependencies": { "mystery-game-engine": "file:./engine" } }
```

A client provides the input, the output, the time and the seed. The seed is a text of 64 characters, each one from `0` to `9` or from `a` to `f`, and every random choice of the game follows from it, so the same seed and the same moves give the same game (`validateSeed` checks one). Take it from the secure random source of your platform and keep it secret: whoever knows it knows every set. The time is a number in the unit of the time limits.

The door is a game session (D86):

1. Build the settings: `completeGame(playerIds)` is a whole match, and any block can be changed on a copy, such as `botCount`, `chosenPositions`, `mainActions`, `mainTurnLimit`, `showSetsAtEnd` or the sizes.
2. `startGameSession(settings, now, seed)` gives the session, or `Invalid` with a reason.
3. `viewFor(session, playerId, now)` gives what that player may know: their view of the match, who must act and until when, and whether the game is over.
4. `sendMove(session, playerId, move, now)` sends a move: `{ kind, move }` on a main turn, or one of `view.player.allowedMoves` in a sub turn. It gives the new view, or `Invalid` with a reason; nothing has changed then, so ask again.

The bots act inside the engine, at once, so whenever the game is not over or paused a player of the client must act. This one runs as it is. Your input replaces `chooseMove`:

```js
import {
  FinalAnswerAction,
  completeGame,
  isInvalid,
  sendMove,
  startGameSession,
  viewFor,
} from "mystery-game-engine";

// 32 bytes from a secure random source; the same seed repeats the game.
const seed = Array.from(crypto.getRandomValues(new Uint8Array(32)), (byte) =>
  byte.toString(16).padStart(2, "0"),
).join("");
const settings = { ...completeGame(["you"]), botCount: 2 };

// Replace this with your user's input.
const chooseMove = ({ player }) =>
  player.allowedMoves?.[0] ?? {
    kind: FinalAnswerAction,
    move: player.globalItemSet.slice(0, player.finalAnswerSetSize),
  };

const session = startGameSession(settings, 0, seed);
if (isInvalid(session)) {
  throw new Error(session.reason);
}
let view = viewFor(session, "you", 0);
while (!view.isGameOver) {
  const answer = sendMove(session, "you", chooseMove(view), 0);
  if (isInvalid(answer)) {
    throw new Error(answer.reason);
  }
  view = answer;
}
console.log(view.player.players);
```

The client may also need these:

- `tick(session, now)` applies a time limit that has ended when no player asks for anything, so a client can use its own timer. It returns `true` when the session changed: ask for the views again.
- `pause(session, now)` stops the time, and `resume(session, now)` goes on from what was left. Meanwhile the views say `isPaused` and `remainingTime`, and every move is refused. Who may pause, and for how long, is up to the client.
- `markAway(session, playerId, now)` says that a player does not play now, for any reason: the engine knows nothing about connections. Their main turns pass at once, and the engine responds for them. `markPresent` brings them back. When every player is away the game pauses by itself, and `markPresent` does not resume it: call `resume`.
- `replaceWithBot(session, playerId, now)` lets a bot play for a player, and `reclaimSeat` gives them their seat back. Every view has `seatStates`, one for each position: `"Present"`, `"Away"` or `"Bot"`.
- `exportSession(session, now)` gives a snapshot: the whole session as plain data, which `JSON.stringify` can write down. `restoreSession(snapshot, registry, log)` gives a new session from it, or `Invalid` with a reason. An unfinished game comes back paused, so call `resume` when everybody is ready.
- The registry says what each name in a snapshot means. `engineRegistry()` is enough for the actions of the engine; add your own main actions to a copy of it. Never change the name of an action, or the games already saved cannot come back.

- `exportLog(session)` gives the replay log: the seed, the settings and every event, with player numbers (1 for the first ID) instead of IDs. Keep it next to the snapshot, and call `exportSession` first. Without its log a game comes back too, but it has none from there on.
- `replay(log, registry, eventCount)` gives the session after that many events, or after all of them, to show a game step by step. In it, the player IDs are the player numbers.

```js
const saved = JSON.stringify({
  snapshot: exportSession(session, now),
  log: exportLog(session),
});

const { snapshot, log } = JSON.parse(saved);
const restored = restoreSession(snapshot, engineRegistry(), log);

const replayed = replay(log, engineRegistry(), 3); // after 3 events
```

Things to know:

- A snapshot and a log hold the seed, so with them anybody can see every set. Share a log only when the game is over, and never use its seed again. Never show a snapshot to a player. Keep only the last one: an older one takes the game back to that moment.

- The session is the only state, and only the engine changes it. A view is a copy: changing it changes nothing.
- A view shows positions, never the ID of another player. `positionOfPlayer` gives a player's own position.
- Any thrown `Error` is a bug: a broken precondition, or a mistake in the code of an action.
- `runScale(settings, sizesToTry, clientMoveFor, seed)` is for testing: it plays the same game once for each combination of sizes, and its reports hold every set.

[`mystery-game-client-demo-js`](https://github.com/RegularNormalDev/mystery-game-client-demo-js) is a complete command line client and browser terminal. It also shows, with end-to-end tests, the prototype cases a client can reach.

## Tests

```sh
npm install        # also the quality tools and the git hooks
npm test           # the engine and the scripts
npm run test:engine
```

Code rules are in [`src/CLAUDE.md`](src/CLAUDE.md).

## Quality checks

Every commit runs prettier and ESLint on the staged files, the type check, jscpd for duplicated code, and the unit tests. Run them by hand with `npm run check`.

## Continuous integration

GitHub Actions runs the same checks on every pull request and on pushes to `develop` and `main`: formatting, types, lint, duplication, and unit tests with line coverage. One comment on the pull request shows the result of each check and suite, and any failed tests.

## The `prototype/` folder

`prototype/` is a git submodule that follows the `develop` branch of the prototype repository, where finished deliveries are published. Its pseudocode is the source of truth: change rules there first, then implement them here.

## Clone

```sh
git clone --recurse-submodules https://github.com/RegularNormalDev/mystery-game-engine-js.git
```

If you already cloned without that option:

```sh
git submodule update --init
```

## Updates

`prototype/` stays at the commit this repository records, and moves only on purpose. To follow the latest published delivery:

```sh
git submodule update --init --remote prototype
git commit -m "Update prototype to delivery N" -- prototype
```

After a `git pull` that moved it, run `git submodule update --init` to refresh your copy.
