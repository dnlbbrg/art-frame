// ESLint flat config for the panel. typescript-eslint "recommended" (not type-checked yet).
// Lab and script .mjs files are plain JS that run in node and drive a browser page.
import js from "@eslint/js";
import tseslint from "typescript-eslint";
import globals from "globals";
import comments from "@eslint-community/eslint-plugin-eslint-comments/configs";

export default tseslint.config(
  { ignores: ["node_modules/**", "dist/**"] },
  {
    linterOptions: { reportUnusedDisableDirectives: "error" },
  },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  comments.recommended,
  {
    rules: {
      // Every eslint-disable must say why.
      "@eslint-community/eslint-comments/require-description": ["error", { ignore: [] }],
      // German copy uses U+00A0 and U+202F on purpose (before %, in numbers); tests assert those strings.
      "no-irregular-whitespace": ["error", { skipStrings: true, skipTemplates: true, skipRegExps: true }],
      "@typescript-eslint/no-unused-vars": ["error", { argsIgnorePattern: "^_", varsIgnorePattern: "^_", caughtErrorsIgnorePattern: "^_", destructuredArrayIgnorePattern: "^_" }],
    },
  },
  {
    files: ["src/**/*.ts"],
    languageOptions: { globals: { ...globals.browser } },
  },
  {
    files: ["test/**/*.ts", "vite.config.ts", "scripts/**/*.ts"],
    languageOptions: { globals: { ...globals.browser, ...globals.node } },
  },
  {
    files: ["scripts/**/*.mjs", "lab/**/*.mjs", "eslint.config.mjs"],
    languageOptions: { sourceType: "module", globals: { ...globals.node, ...globals.browser } },
  },
  // baseline, to be fixed later. Exactly these
  // files and rules are relaxed, every other file (and every new file) is strict. Remove an entry once it is fixed.
  {
    files: ["src/views/frames/frame-detail.ts"],
    rules: { "@typescript-eslint/no-this-alias": "off" },
  },
  {
    files: ["src/views/library/library-view.ts"],
    rules: { "@typescript-eslint/no-this-alias": "off", "@typescript-eslint/no-unused-vars": "off" },
  },
  {
    files: ["src/components/af-sheet.ts"],
    rules: { "@typescript-eslint/no-this-alias": "off", "@typescript-eslint/no-unused-vars": "off" },
  },
  {
    files: ["src/components/af-menu.ts"],
    rules: { "@typescript-eslint/no-unused-expressions": "off" },
  },
  {
    files: [
      "src/app-shell.ts",
      "src/views/frames/frames-view.ts",
      "src/views/registry.ts",
      "src/views/schedules/schedules-view.ts",
      "src/views/wall/geometry.ts",
      "src/views/wall/wall-view.ts",
      "test/activity-phases.test.ts",
      "test/frames-library-copy.test.ts",
      "test/frames-logic.test.ts",
      "test/frames-detail-states.test.ts",
      "test/library/lib-grid.test.ts",
      "test/design-rules-primitives.test.ts",
      "test/design-rules-states.test.ts",
      "test/outlet-engine.test.ts",
      "test/schedules-sleep.test.ts",
      "test/wall-default-slots.test.ts",
    ],
    rules: { "@typescript-eslint/no-unused-vars": "off" },
  },
  {
    files: ["test/onboarding-components.test.ts"],
    rules: { "@typescript-eslint/no-non-null-asserted-optional-chain": "off" },
  },
  {
    // scripts/check-tokens.mjs is relaxed for dead-code cleanup; test/frames-logic.test.ts matches a backspace on purpose.
    files: ["scripts/check-tokens.mjs", "test/frames-logic.test.ts"],
    rules: { "no-control-regex": "off" },
  },
);
