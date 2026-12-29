// The lint rules of every repository of the game: this one, and the ones that
// link it and call lintRules from their own eslint.config.js. The size and
// nesting limits are the code style rules of engine/CLAUDE.md, enforced instead
// of only written down.
import js from "@eslint/js";
import prettier from "eslint-config-prettier";
import jsdoc from "eslint-plugin-jsdoc";
import sonarjs from "eslint-plugin-sonarjs";
import globals from "globals";
import tseslint from "typescript-eslint";

const TYPESCRIPT_FILES = ["**/*.ts"];

/**
 * @param options.sourceFiles Code, where the size limits and JSDoc apply.
 * @param options.testFiles Tests, which are long by nature.
 * @param options.ignores What ESLint never reads.
 */
export function lintRules({ sourceFiles, testFiles, ignores }) {
  return [
    { ignores },
    js.configs.recommended,
    sonarjs.configs.recommended,
    {
      languageOptions: { ecmaVersion: 2024, globals: globals.node },
      rules: {
        eqeqeq: "error",
        "no-var": "error",
        "prefer-const": "error",
        "no-console": "error",
        "max-lines": [
          "error",
          { max: 500, skipBlankLines: true, skipComments: true },
        ],
      },
    },
    ...tseslint.configs.strict.map((config) => ({
      ...config,
      files: TYPESCRIPT_FILES,
    })),
    {
      // The "Types" rules of engine/CLAUDE.md. `as const` is still allowed; any
      // other cast needs an eslint-disable-next-line that says why it is safe.
      files: TYPESCRIPT_FILES,
      rules: {
        "@typescript-eslint/consistent-type-assertions": [
          "error",
          { assertionStyle: "never" },
        ],
        "@typescript-eslint/consistent-type-definitions": ["error", "type"],
        "@typescript-eslint/consistent-type-imports": "error",
        "@typescript-eslint/explicit-module-boundary-types": "error",
        // A domain word gets its own name, even for a simple type (Item).
        "sonarjs/redundant-type-aliases": "off",
        "@typescript-eslint/ban-ts-comment": [
          "error",
          { "ts-expect-error": "allow-with-description" },
        ],
      },
    },
    {
      files: sourceFiles,
      plugins: { jsdoc },
      rules: {
        "max-lines-per-function": [
          "error",
          { max: 20, skipBlankLines: true, skipComments: true },
        ],
        "max-depth": ["error", 2],
        complexity: ["error", 6],
        "sonarjs/cognitive-complexity": ["error", 10],
        "jsdoc/require-jsdoc": [
          "error",
          { publicOnly: true, require: { FunctionDeclaration: true } },
        ],
        // A parameter is documented only when there is more to say than its type.
        "jsdoc/check-param-names": [
          "error",
          { disableMissingParamChecks: true },
        ],
        "jsdoc/check-tag-names": "error",
      },
    },
    {
      // The types are in the code, never in JSDoc too.
      files: TYPESCRIPT_FILES,
      plugins: { jsdoc },
      rules: { "jsdoc/no-types": "error" },
    },
    {
      // Test tables and describe blocks are long by nature; sonarjs's test
      // rules assume other frameworks than node:test.
      files: testFiles,
      rules: {
        "sonarjs/no-nested-functions": "off",
        "sonarjs/assertions-in-tests": "off",
      },
    },
    prettier,
  ];
}
