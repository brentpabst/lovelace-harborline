import eslint from "@eslint/js";
import { defineConfig } from "eslint/config";
import tseslint from "typescript-eslint";

export default defineConfig(
  { ignores: [".local/**", "dist/**", "release/**"] },
  eslint.configs.recommended,
  ...tseslint.configs.recommended,
  {
    files: ["**/*.{ts,mts}"],
    rules: {
      "no-empty": ["error", { allowEmptyCatch: true }],
      "@typescript-eslint/no-unused-vars": [
        "error",
        {
          args: "after-used",
          argsIgnorePattern: "^_",
          caughtErrorsIgnorePattern: "^_",
        },
      ],
    },
  },
  {
    // Some external HA and provider payloads have integration-defined attributes.
    // Type the normalized data and UI edges without pretending every third-party schema is fixed.
    files: ["src/**/*.{ts,mts}"],
    rules: { "@typescript-eslint/no-explicit-any": "off" },
  },
  {
    files: [
      "src/entity-id.mts",
      "src/ha-attributes.mts",
      "src/weather-reading.mts",
      "src/recorder-history.mts",
      "src/device-entities.mts",
    ],
    rules: { "@typescript-eslint/no-explicit-any": "error" },
  },
);
