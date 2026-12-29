// The evidence sections the report tests use: one of each shape a repository can
// ask for in its ci-report.json.
import type { EvidenceSection } from "../../ci-report/markdown.ts";

const STORIES = {
  stories: true,
  ranAs:
    "Each story ran games of the CLI, with the output attached. The outputs",
};

export const EVIDENCE_SECTIONS: readonly EvidenceSection[] = [
  {
    specs: ["final-answer"],
    title: "Final-answer evidence (client side)",
    command: "judge",
    games: { kind: "match", command: "play-final-answer" },
  },
  {
    specs: ["guessing-response"],
    title: "Guessing-response evidence (client side)",
    command: "respond",
  },
  {
    specs: ["guess"],
    title: "Guess evidence (client side)",
    ranAs:
      "Each case ran as a `play-guess` or `play-match` game, with its output attached. The outputs",
  },
  {
    specs: ["item-collection"],
    title: "Item-collection evidence (client side)",
    command: "partition",
  },
  {
    specs: ["game-settings"],
    title: "Game-settings evidence (client side)",
    ...STORIES,
  },
  {
    specs: ["game-session"],
    title: "Game-session evidence (client side)",
    ...STORIES,
  },
  { specs: ["match"], title: "Match evidence (client side)", ...STORIES },
  {
    specs: ["turn", "main-turn", "sequential-main-turn", "sub-turn"],
    title: "Turn evidence (client side)",
    ...STORIES,
  },
];
