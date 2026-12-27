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

In the menu and the browser terminal, games are animated: each bot decides behind a spinner, its turn appears typed out, and a time limit counts down on the prompt, longer by the time the animation may take, so it never costs you (at 0 the game goes on without you). Each guess shows who answers, one by one: a player thinks behind a spinner, then the line becomes their answer, with an emoji marker (or plain markers with Emoji off in Settings, or `MYSTERY_EMOJI=off`). The home menu's **Settings** choose the speed (Off, Slow, Normal, Fast; Normal by default), and `MYSTERY_ANIMATION=off|slow|normal|fast npm start` sets it at start; a plain pipe is never animated. With the animation off, the turns are still listed with their markers, all at once; only scripts and pipes get one line per turn.

A match opens with a short welcome: what is hidden (the Remaining Item Set too, when the game has one), and why a wrong Final Answer is a risk. In the menu and the browser, press Enter to start once you have read it. After a game played from the menu, press Enter to return to it, so you can read how it ended first.

## What you can do

| Command                  | What it does                                                   |
| ------------------------ | -------------------------------------------------------------- |
| `play-final-answer`      | Give your one Final Answer against bots                        |
| `play-guessing-response` | Respond to a random guess, as player 2                         |
| `play-guess`             | Make one guess and see the responses, as player 1              |
| `play-match`             | Play the complete game against bots                            |
| `settings`               | Print the settings of `play-match`, and whether they are valid |
| `judge`                  | Judge one Final Answer against a set you give                  |
| `respond`                | See, and check, how a player may respond to a guess            |
| `partition`              | Split a Global Item Set into subsets                           |
| `scenario`, `scale`      | Run automatic test scenarios, one or every size combination    |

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

In the two whole games, `--position N` chooses your seat, or the engine draws one. `--turn-time T` and `--response-time T` set the engine's time limits, as a preset (`off`, `slow` 2 minutes, `medium` 60 s, `fast` 30 s, `turbo` 15 s) or seconds; in the menu they are presets, and Turn time is never below Response time: the client passes it the real time (`shared/round/clock.js`), and a move typed after the time ended is not sent, because the engine has already played that turn.

| Command                  | The game                                                                                                    |
| ------------------------ | ----------------------------------------------------------------------------------------------------------- |
| `play-final-answer`      | Only `FinalAnswerAction`, at your `--position` or a drawn one, until somebody wins                          |
| `play-guess`             | Only `GuessAction`, you at position 1, one main turn, and every set is shown at the end                     |
| `play-guessing-response` | The same, with you at position 2: a bot guesses, and you are the first to respond, from your `allowedMoves` |
| `play-match`             | The complete game, at your `--position` or a drawn one                                                      |

- `match/moves.js` reads `guess 1 2 3` as `{ kind: GuessAction, move }`, `answer 1 2 3` as `{ kind: FinalAnswerAction, move }`, and a response as an item or `skip`.
- `match/match-output.js` prints each finished turn, with `Hidden` for items you may not know.
- `scenario` and `scale` play the same games with `runScale`, with a ready-made move (`--answer`, `--response`), and print its reports.

The evidence commands use the rules of one action without a game:

- `final-answer/judge.js`, for `judge`: `evaluateFinalAnswer` gives the verdict and `outcomeOfFinalAnswer` the outcome.
- `guessing-response/respond.js`, for `respond`: `matchingItems`, `allowedResponses` and, with `--show` or `--skip`, `acceptResponse`.
- `item-collection/partition.js`, for `partition`: `createSubset`, `partitionItemSet` and `findSubset`.

## Layout

| Path                       | Contents                                                                              |
| -------------------------- | ------------------------------------------------------------------------------------- |
| `bin/mystery.js`           | Program entry                                                                         |
| `src/program/`             | The entry: menu, shell or single command, and the debug lines                         |
| `src/menus/`               | The home menu, How to play, and the home Settings (animation, emoji)                  |
| `src/final-answer/`        | `play-final-answer`, `judge`, scenarios                                               |
| `src/guess/`               | `play-guess`                                                                          |
| `src/guessing-response/`   | `play-guessing-response`, `respond`, scenarios                                        |
| `src/match/`               | `play-match`                                                                          |
| `src/item-collection/`     | `partition`                                                                           |
| `src/shared/round/`        | Playing an engine session, with the time and randomness it is given                   |
| `src/shared/view/`         | What a person reads: every sentence (`texts.en.json`), formatting, animation, markers |
| `src/shared/command-line/` | Reading typed options and named time limits                                           |
| `src/shared/menu/`         | The arrow-key screens                                                                 |
| `src/shared/terminal/`     | Key and line terminals                                                                |
| `web/`                     | The browser terminal                                                                  |

## Tests

```sh
npm test                         # unit tests
npx playwright install chromium  # once
npm run test:e2e                 # the CLI and the browser terminal
```

Detailed rules for contributors are in [`CLAUDE.md`](CLAUDE.md).
