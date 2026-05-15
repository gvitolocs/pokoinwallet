const tsParser = require("@typescript-eslint/parser");
const tsPlugin = require("@typescript-eslint/eslint-plugin");

module.exports = [
  {
    files: ["src/**/*.ts"],
    languageOptions: {
      parser: tsParser,
      parserOptions: {
        project: "./tsconfig.json",
      },
    },
    plugins: {
      "@typescript-eslint": tsPlugin,
    },
    rules: {
      "max-len": ["warn", {code: 120}],
      "object-curly-spacing": ["error", "always"],
      "quotes": ["error", "double", {avoidEscape: true}],
      "comma-dangle": ["error", "always-multiline"],
    },
  },
];
