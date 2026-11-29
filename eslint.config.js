import tsParser from "@typescript-eslint/parser";

export default [
  { ignores: ["dist/**", "dist-ssr/**", ".local/**", ".worktrees/**"] },
  {
    files: ["**/*.{js,ts,tsx}"],
    languageOptions: { parser: tsParser },
    rules: {
      eqeqeq: "error",
      "no-console": "error",
      "no-debugger": "error",
      "no-dupe-keys": "error",
      "no-fallthrough": "error",
      "no-unreachable": "error",
      "no-var": "error",
      "prefer-const": "error",
    },
  },
];
