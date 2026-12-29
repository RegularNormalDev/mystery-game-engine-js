# mystery-game-js

TypeScript implementation of the [Engine Game Prototype](https://github.com/RegularNormalDev/engine-game-vibe-pseudocoding), which describes the game as language-agnostic pseudocode.

The game lives in `engine/` and is built one prototype interaction at a time. It covers deliveries 1 to 3 and delivery 4 up to interaction 5: `action` (`action`, `final-answer`, `guess`, `guessing-response`), `item` (`item-collection`, `item-distribution`), `turn` (`turn`, `main-turn`, `sequential-main-turn`, `sub-turn`), `match`, `game` (`game-settings`, `game-session`), `randomness`, `bot` and `scale-run`. The configs of earlier deliveries (`isolated-config`, `connected-config`) and `turn-flow` were replaced by `game-session` and the match.

There are three flows, and whole matches that join them:

- **Final answer:** players each give one Final Answer until there is one winner.
- **Guess:** a player guesses a set of items, and the others see what it shows.
- **Guessing response:** players respond to a guess in turn, by showing a matching item or skipping.
- **Match:** main turns of guesses and Final Answers, with responses, until there is one winner.

## Tests

Node 22.18 or later.

```sh
npm install          # at the root: lint, duplication and formatting tools, and git hooks
cd engine
npm install
npm test
```

## Quality checks

Every commit runs prettier and ESLint on the staged files, the type check, jscpd for duplicated code, and the unit tests. Run them by hand with `npm run check` at the root.

## Continuous integration

GitHub Actions runs the same checks on every pull request and on pushes to `develop` and `main`: formatting, types, lint, duplication, and unit tests with line coverage. One comment on the pull request shows the result of each check and suite, and any failed tests.

## Client

[`mystery-game-client-demo-js`](https://github.com/RegularNormalDev/mystery-game-client-demo-js) is a command line client and browser terminal that uses the engine as a Node library. It also shows, with end-to-end tests, the prototype cases a client can reach.

## The `prototype/` folder

`prototype/` is a git submodule that follows the `develop` branch of the prototype repository, where finished deliveries are published. Its pseudocode is the source of truth: change rules there first, then implement them here.

## Clone

```sh
git clone --recurse-submodules https://github.com/RegularNormalDev/mystery-game-js.git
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
