// Lint rules for engine/, client/ and scripts/. The size and nesting limits are
// the code style rules of engine/CLAUDE.md, enforced instead of only written down.
import js from "@eslint/js";
import prettier from "eslint-config-prettier";
import jsdoc from "eslint-plugin-jsdoc";
import sonarjs from "eslint-plugin-sonarjs";
import globals from "globals";
import tseslint from "typescript-eslint";

const SOURCE_FILES = [
  "engine/src/**/*.{js,ts}",
  "client/{src,bin,web}/**/*.{js,ts}",
];
const TEST_FILES = ["**/test/**/*.{js,ts}", "client/playwright.config.{js,ts}"];
const TYPESCRIPT_FILES = ["**/*.ts"];

export default [
  {
    ignores: [
      "prototype/",
      "**/node_modules/",
      "client/test-results/",
      "client/playwright-report/",
      "report/",
      "**/results/",
    ],
  },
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
    files: SOURCE_FILES,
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
      "jsdoc/check-param-names": ["error", { disableMissingParamChecks: true }],
      "jsdoc/check-tag-names": "error",
    },
  },
  {
    // In JavaScript the types are in JSDoc.
    files: SOURCE_FILES,
    ignores: TYPESCRIPT_FILES,
    rules: {
      "jsdoc/require-param": "error",
      "jsdoc/require-returns": ["error", { checkGetters: false }],
      "jsdoc/no-undefined-types": "error",
    },
  },
  {
    // In TypeScript the types are in the code, never in JSDoc too.
    files: TYPESCRIPT_FILES,
    plugins: { jsdoc },
    rules: { "jsdoc/no-types": "error" },
  },
  {
    // The web server's only output is its structured JSON log.
    files: ["client/web/server.{js,ts}"],
    rules: { "no-console": ["error", { allow: ["log"] }] },
  },
  {
    // Test tables and describe blocks are long by nature; sonarjs's test
    // rules assume other frameworks than node:test.
    files: TEST_FILES,
    rules: {
      "sonarjs/no-nested-functions": "off",
      "sonarjs/assertions-in-tests": "off",
    },
  },
  prettier,
];
