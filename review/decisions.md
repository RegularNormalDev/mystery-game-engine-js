# Decisions of the human

Answers the human gave to the reviewer's questions, and calls they made about the delivery. The reviewer reads this file and does not raise these points again. Add an entry when you answer a question; the reviewer's report and `results/review-evidence.json` name what was asked.

Older entries name the engine's files by their earlier paths, under `engine/`.

Format: `- [date] [module or area] decision. Why, if it matters.`

- [2026-12-17] [turn-flow] Turn-flow functions change the state objects they receive (turn order, match, round) and return the same object, as the prototype's pseudocode says. Only item sets, guesses and partitions are never changed.
- [2026-12-27] [engine] The public exports the prototype does not name (`PlayerStatus`, `FinalAnswerCorrectness`, `FinalAnswerOutcome`, `ResponseType`, `ActionOrigin`, `SubsetKind`, `ReportStatus`, and `isInvalid`) are how JavaScript gives the prototype's types and verdicts to a client. They are documented in `engine/CLAUDE.md` and locked by `engine/test/index.test.js`. Not a gap.
- [2026-12-27] [action] A kind that leaves out `requires` requires nothing, in every function that reads it (`validateMainAction`, `validateChainedAction`, `requiredActions`): JavaScript has `null` and `undefined` for the prototype's `none`.
- [2026-12-27] [game-session] A client's action kind need not be frozen: `copyOf` keeps any record that holds a function as it is, because a move names a kind by its identity. Freezing stays the Engine's own style for its kinds, not a rule for clients.
- [2026-12-27] [scale-run] `runGame` (R13) stays internal: a client tests with `runScale`, which plays one game per combination of sizes through `runGame`. The engine test covers R13.
- [2026-12-27] [engine] Internal helpers that the prototype does not name (`ActionChoice`, `MoveSubmitter`, `RemainingPlayersOutcome`, `copyOf`, `VALID`, `invalid`, `firstBrokenRule`, `hasDuplicate`) are how JavaScript writes the pseudocode's steps. They are not exported. Not a gap.
- [2026-12-28] [game-session] V7 checks that neither the seed nor the live random state of the match (`session.match.randomState`, which moves on from the seed) appears in any view.
- [2026-12-28] [engine] `copyOf` keeps only records that hold functions (action kinds, turn types), which are known by their identity. A frozen record without functions is copied like any other, because `Object.freeze` is shallow: frozen settings no longer share their lists with the session (S3).
- [2026-12-28] [action, game-settings, game-session] The invalid-input cases check the status `Invalid` as well as the reason, through `invalidReason` (`engine/test/support/verdicts.js`).
- [2026-12-28] [scale-run, game-session] Every invalid-input case checks its statuses as well as its reasons (scale-run I2, I4), and every case about what everyone sees checks each player's view (game-session M3, T2). The engine tests were searched for both patterns, so none is left.
- [2026-12-28] [ci-report] A section of story tests counts both the stories and the cases they show ("4 of 4 stories passed, showing 13 cases").
- [2026-12-29] [engine] The public TypeScript types the prototype does not name (`ChainedActionKind`, `MainActionKind`, `RandomState`, `ClientMoveFor`, `Status` and `Check`) are how TypeScript gives the prototype's records and verdicts to a client. Accepted, like the runtime exports of 2026-12-27. Not a gap.
- [2026-12-29] [final-answer] The public types `Outcome` and `Correctness` are now `FinalAnswerOutcome` and `FinalAnswerCorrectness`, the same names as their values. Why: in the vocabulary an outcome belongs to every main action, and Guess already has `GuessOutcome`.
- [2026-12-29] [client] The client left this repository for `mystery-game-client-demo-js`, with its evidence and the decisions about it. This review covers the engine only: which cases a client shows, or cannot reach, is not a gap here.
