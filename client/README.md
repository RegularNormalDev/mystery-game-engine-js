# mystery-game-client

A command line client and browser terminal to play and test [`mystery-game-engine`](../engine/README.md). It reads what you type, asks the engine and prints the answer. It holds no game rules: sizes, moves, outcomes and winners all come from the engine.

## Run it

Node 22 or later.

```sh
npm install                # also links ../engine
npm start                  # arrow-key menu
node bin/mystery.js shell  # typed commands
node bin/mystery.js help
npm run web                # browser terminal, http://localhost:4173
```

`--seed N` repeats the same random draws. `--debug` writes JSON lines to stderr, hidden sets included. In the menu, **Debug** in Settings does the same.

## What you can do

| Command                  | What it does                                                |
| ------------------------ | ----------------------------------------------------------- |
| `play-final-answer`      | Give your one Final Answer against bots                     |
| `play-guessing-response` | Respond to a random guess, as player 2                      |
| `play-guess`             | Make one guess and see the responses, as player 1           |
| `play-match`             | Play a whole match, as player 1                             |
| `judge`                  | Judge one Final Answer against a set you give               |
| `respond`                | See, and check, how a player may respond to a guess         |
| `partition`              | Split a Global Item Set into subsets                        |
| `scenario`, `scale`      | Run automatic test scenarios, one or every size combination |

```sh
node bin/mystery.js play-match --players 3 --player-set 2 --seed 7
node bin/mystery.js judge --global 9 --correct 1,3,9 --final-answer 9,1,3
node bin/mystery.js respond --global 8 --held 3,4,5 --guessed 1,4 --show 4
```

## How it uses the engine

Every name below comes from `"mystery-game-engine"`. The client never imports engine files.

Each `play-*` command is one game session of the engine (D86). `shared/round/client-games.js` builds its settings from `completeGame`: you are the only player of the client, and the engine's bots play the other positions, at once. `shared/round/session-round.js` plays it:

```text
startGameSession → viewFor → typed line → read (shared/round/read-items.js) → sendMove
                                                                              ├─ a view: print what is new
                                                                              └─ Invalid: print its reason and ask again
```

A refused move changes nothing in the engine, so asking again is safe. Whenever the game is not over, you must act: the bots never wait.

| Command                  | The game                                                                                                    |
| ------------------------ | ----------------------------------------------------------------------------------------------------------- |
| `play-final-answer`      | Only `FinalAnswerAction`, you at position 1, until somebody wins                                            |
| `play-guess`             | Only `GuessAction`, you at position 1, one main turn, and every set is shown at the end                     |
| `play-guessing-response` | The same, with you at position 2: a bot guesses, and you are the first to respond, from your `allowedMoves` |
| `play-match`             | The complete game, with you at position 1                                                                   |

- `match/moves.js` reads `guess 1 2 3` as `{ kind: GuessAction, move }`, `answer 1 2 3` as `{ kind: FinalAnswerAction, move }`, and a response as an item or `skip`.
- `match/match-output.js` prints each finished turn, with `Hidden` for items you may not know.
- `scenario` and `scale` play the same games with `runScale`, with a ready-made move (`--answer`, `--response`), and print its reports.

The evidence commands use the rules of one action without a game:

- `final-answer/judge.js`, for `judge`: `evaluateFinalAnswer` gives the verdict and `outcomeOfFinalAnswer` the outcome.
- `guessing-response/respond.js`, for `respond`: `matchingItems`, `allowedResponses` and, with `--show` or `--skip`, `acceptResponse`.
- `item-collection/partition.js`, for `partition`: `createSubset`, `partitionItemSet` and `findSubset`.

## Layout

| Path                     | Contents                                             |
| ------------------------ | ---------------------------------------------------- |
| `bin/mystery.js`         | Program entry                                        |
| `src/cli.js`             | Menu, shell or single command                        |
| `src/commands.js`        | Runs a command with its flow                         |
| `src/home-menu.js`       | The first menu                                       |
| `src/final-answer/`      | `play-final-answer`, `judge`, scenarios              |
| `src/guess/`             | `play-guess`                                         |
| `src/guessing-response/` | `play-guessing-response`, `respond`, scenarios       |
| `src/match/`             | `play-match`                                         |
| `src/item-collection/`   | `partition`                                          |
| `src/shared/`            | Terminal, menu, option reading, round helpers, texts |
| `src/texts.en.json`      | Every sentence the client shows                      |
| `web/`                   | The browser terminal                                 |

## Tests

```sh
npm test                         # unit tests
npx playwright install chromium  # once
npm run test:e2e                 # the CLI and the browser terminal
```

Detailed rules for contributors are in [`CLAUDE.md`](CLAUDE.md).
