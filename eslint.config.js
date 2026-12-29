// Lint rules for src/, test/ and scripts/: which files each kind is. The
// rules are in eslint.shared.js.
import { lintRules } from "./eslint.shared.js";

export default [
  ...lintRules({
    sourceFiles: ["src/**/*.ts"],
    testFiles: ["**/test/**/*.ts"],
    ignores: ["prototype/", "**/node_modules/", "**/results/"],
  }),
];
