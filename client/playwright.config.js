// Two end-to-end projects: the CLI as a process, and the same CLI through the
// browser terminal that Playwright MCP also uses.
import { defineConfig, devices } from "@playwright/test";

const WEB_PORT = 4173;

export default defineConfig({
  testDir: "test/e2e",
  fullyParallel: true,
  // In CI the HTML report keeps the screenshots, and JUnit feeds the PR report.
  reporter: process.env.CI
    ? [
        ["list"],
        ["html", { open: "never", outputFolder: "results/e2e-html" }],
        ["junit", { outputFile: "results/e2e.xml" }],
      ]
    : "list",
  projects: [
    {
      name: "cli",
      testMatch: [
        "cli.spec.js",
        "web-server.spec.js",
        "guess.spec.js",
        "game-settings.spec.js",
        "game-session.spec.js",
        "match.spec.js",
        "turn.spec.js",
        "sequential-main-turn.spec.js",
      ],
    },
    {
      name: "web-terminal",
      // Every page starts its own CLI process behind a WebSocket. Alongside
      // the CLI project on a busy machine (or a small CI runner), that can
      // take longer than the default 5 s wait for text. A wrong text still
      // fails: the wait only gives slow output time to arrive. No retries,
      // so a real failure is never hidden.
      expect: { timeout: 15_000 },
      testMatch: [
        "web-terminal.spec.js",
        "final-answer.spec.js",
        "item-collection.spec.js",
        "guessing-response.spec.js",
      ],
      use: {
        ...devices["Desktop Chrome"],
        baseURL: `http://localhost:${WEB_PORT}`,
      },
    },
  ],
  webServer: {
    command: "node web/server.js",
    url: `http://localhost:${WEB_PORT}`,
    // Animation and emoji are off for every browser test unless it opens
    // ?animation=…&emoji=on.
    env: {
      PORT: String(WEB_PORT),
      MYSTERY_ANIMATION: "off",
      MYSTERY_EMOJI: "off",
    },
    reuseExistingServer: !process.env.CI,
  },
});
