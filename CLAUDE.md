# CLAUDE.md

## Project purpose

This repository implements, in TypeScript, the game specified as pseudocode in `prototype/`.

## Layout

| Folder                                                                                                                                                        | Contents                                                                                                                                | Rules                       |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- | --------------------------- |
| `prototype/`                                                                                                                                                  | The specification (git submodule)                                                                                                       | Read-only                   |
| `engine/`                                                                                                                                                     | The game, as the Node library `mystery-game-engine`. All game rules live here.                                                          | `engine/CLAUDE.md`          |
| `client/`                                                                                                                                                     | CLI and browser terminal to test the engine by hand and with Playwright (runner and MCP). Uses the engine only through its package API. | `client/CLAUDE.md`          |
| `.mcp.json`                                                                                                                                                   | The Playwright MCP server used by the client's automated tests                                                                          | `client/CLAUDE.md`          |
| `package.json`, `tsconfig.json`, `eslint.config.js`, `eslint.shared.js`, `ci-report.json`, `.jscpd.json`, `.prettierignore`, `.husky/`, `review/`, `scripts/` | Repository tooling only: types, lint, duplication, formatting and git hooks for `engine/` and `client/`                                 | This file, "Quality checks" |

## The prototype

- `prototype/` is a git submodule of `RegularNormalDev/engine-game-vibe-pseudocoding` that follows its `develop` branch (see `.gitmodules`), where finished deliveries are published. Treat it as read-only: never edit files in it.
- The recorded commit moves only on purpose, in its own commit: to start a delivery, or to bring in the fix of a loophole. See "Loopholes".
- The pseudocode is the source of truth. If a rule must change, it changes in the prototype repository first.
- `prototype/CLAUDE.md` applies to the prototype repository only. Its rule against creating source code does not apply here.

## Build order

Implement a delivery one interaction at a time, in order. Start only when the user asks for it.

- Before writing code, read `prototype/deliverableN/interactionM/intent.md` and its module files.
- Follow that interaction as written, even when a later one changes the rule. For example, the `Player` subset kind of delivery 2, interaction 1 is renamed to `PlayerSet` in interaction 4.
- Name things as `prototype/vocabulary.md` says; interaction 5 of delivery 2 renamed earlier names to match it.
- Do not build ahead for later interactions (YAGNI).
- Turn each module's given / when / then test cases into tests.
- Deliveries 1 to 4 are finished. The specification of delivery 4 is `prototype/deliverable4/`. The specifications of earlier deliveries are on their own branches of the prototype repository (`delivery1` to `delivery3`), not in the submodule.

## Loopholes

A loophole is a rule of the prototype that is missing, ambiguous or contradictory.

1. Stop. Do not choose a rule in the code.
2. Open an issue in the prototype repository with the label `loophole`: the module, the test case or rule, and what is unclear. Tell the user.
3. The user decides, and the prototype gets one more interaction with the fix.
4. Move `prototype/` to the last commit of that fix, in its own commit, then implement the interaction.

## Engineering principles

- **Clean Code**: meaningful names, small single-purpose functions, no duplication, clear control flow.
- **TDD**: write the test for a behaviour before the behaviour.
- **DDD**: use the prototype's ubiquitous language, and keep the domain separate from I/O and presentation.
- **XP**: small steps, the simplest design that passes the tests, refactor when the design shows friction.
- **Functional core, imperative shell**: the rules are pure functions over plain records. They receive what they need, return the result, and change nothing they receive, and their `readonly` types say so. Only the stateful shell around them holds state: `GameSession`. The client and `scale-run` play through it. See `engine/CLAUDE.md`.

## Quality checks

Run `npm install` once at the repository root: it installs the tools and the git hooks (Husky).

| When         | What runs                                                                                | Fails on                                            |
| ------------ | ---------------------------------------------------------------------------------------- | --------------------------------------------------- |
| `git commit` | `lint-staged`: prettier, then ESLint on the staged files                                 | Any ESLint error or warning                         |
| `git commit` | `npm run typecheck` (`tsc --noEmit`) on the whole code base                              | Any type error                                      |
| `git commit` | `npm run duplicates` (jscpd) on the whole code base                                      | Any clone of 50 tokens or 5 lines                   |
| `git commit` | `npm test`: engine and client unit tests                                                 | Any failing test                                    |
| `git push`   | `npm run test:e2e`: Playwright, CLI and browser terminal                                 | Any failing test                                    |
| Pull request | GitHub Actions `CI`: the same checks, unit tests with coverage, and the end-to-end tests | Any failure; the result is posted as one PR comment |

- `npm run check` runs the commit checks on the whole repository: formatting, types, lint, duplication, unit tests.
- ESLint enforces the code style limits of `engine/CLAUDE.md` (functions up to 20 lines, files under 500 lines, depth 2, complexity 6, cognitive complexity 10), sonarjs code smells, and JSDoc on exported functions.
- Fix a finding instead of silencing it. A real false positive gets a one-line `eslint-disable-next-line` with the reason.
- Never bypass the hooks with `--no-verify`. If a hook cannot run, say why and ask the user.
- CI (`.github/workflows/ci.yml`) is the gate; the hooks are the early warning. The `Report` job keeps one comment per pull request up to date (`scripts/ci-report.ts`), and the Playwright HTML report with the screenshots and game outputs of the client evidence (the actions, item-collection, game-settings, game-session, match and the turns) is a run artifact.
- Another repository of the game links this one and uses its tools, so they are not copied: the lint rules (`lintRules` of `eslint.shared.js`), the compiler options (`tsconfig.json`) and the CI report (`scripts/ci-report.ts`, which reads the `ci-report.json` of the repository it runs in). Keep what is only about this repository out of them.
- Tool versions are pinned. Upgrade them on purpose, in their own commit.

## Delivery review

An independent reviewer, another AI agent started as a new process every time, checks the delivery against the prototype for correctness, completeness and coherence. The user runs it; no hook does.

- `npm run review:evidence` collects facts, with no AI: which prototype cases no test names, banned vocabulary words, spec names against engine names, and the results of every check. It writes `results/review-evidence.json`. `--skip-e2e` leaves the end-to-end tests out.
- `npm run review` collects the evidence if it is not fresh, then asks the reviewer, and saves `results/review.md`. The script stamps the report with a fingerprint of the code, and rejects a report whose reviewer changed a file.
- `npm run review:status` says whether the report is missing, stale (the code changed after it), invalid, or fresh with its verdict and open questions. Its exit code is 0 only for a fresh report that approves with no open question.
- The reviewer is a setting, `review/reviewer.json`, not tied to one tool. Its instructions are `review/reviewer-prompt.md`; the cases and scan folders are in `review/modules.json`. The human's answers to its questions go in `review/decisions.md`, so it does not ask them again.
- `results/review.md` is not committed.

When the user asks to commit, to open a pull request, or to approve one, run `npm run review:status` first:

- Missing, stale or invalid: stop and tell the user to run `npm run review`. Do not run the reviewer unasked.
- Fresh with open questions or "Changes needed": tell the user what they are, and do not commit until they decide.
- Fresh and ready: go on. When opening a pull request, paste the report into its description.

## Git flow

- `main` holds releases. `develop` integrates finished work. Never commit directly to either.
- Branch from `develop`: `feature/<name>` for new work, `bugfix/<name>` for fixes. A delivery is one branch, `feature/deliveryN`, with one commit per interaction.
- Push the branch and open a pull request into `develop`. The user merges it; never merge it yourself unless the user asks for that pull request.
- Merge every pull request with a merge commit, never a squash or a rebase.
- Release, only when the user asks, after the client plays the delivery with success. The prototype releases the recorded commit first. Then: pull request from `develop` into `main`; after it is merged, tag the merge commit `v0.0.N` and create the GitHub release.
- After a merge, offer to delete the branch, local and remote. Never delete `main`, `develop` or an unmerged branch.
