// Lint rules for engine/ and scripts/: which files each kind is. The
// rules are in eslint.shared.js.
import { lintRules } from "./eslint.shared.js";

export default [
  ...lintRules({
    sourceFiles: ["engine/src/**/*.ts"],
    testFiles: ["**/test/**/*.ts"],
    ignores: ["prototype/", "**/node_modules/", "**/results/"],
  }),
];
