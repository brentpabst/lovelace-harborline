import { defineConfig } from "eslint/config";
import prettier from "eslint-plugin-prettier";
import tseslint from "typescript-eslint";

export default defineConfig({
  files: ["**/*.{js,mjs,cjs,jsx,ts,mts,cts,tsx}"],
  languageOptions: { parser: tseslint.parser },
  plugins: { prettier },
  rules: {
    // A separate, formatting-only lint pass, so unchanged legacy code stays untouched.
    "prettier/prettier": ["error", {}, { usePrettierrc: false }],
  },
});
