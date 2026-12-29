// Lint rules for engine/, client/ and scripts/: which files each kind is. The
// rules are in eslint.shared.js.
import { lintRules } from "./eslint.shared.js";

export default [
  ...lintRules({
    sourceFiles: ["engine/src/**/*.ts", "client/{src,bin,web}/**/*.ts"],
    testFiles: ["**/test/**/*.ts", "client/playwright.config.ts"],
    ignores: [
      "prototype/",
      "**/node_modules/",
      "client/test-results/",
      "client/playwright-report/",
      "report/",
      "**/results/",
    ],
  }),
  {
    // The web server's only output is its structured JSON log.
    files: ["client/web/server.ts"],
    rules: { "no-console": ["error", { allow: ["log"] }] },
  },
];
