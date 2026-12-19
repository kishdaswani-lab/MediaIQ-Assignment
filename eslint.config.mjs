import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    ".next-isolated/**",
    ".next-m43-build/**",
    ".next-m43-verify/**",
    ".next-m44-verify/**",
    ".next-m44-apply/**",
    ".next-m45-verify/**",
    ".next-m46-verify/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    "supabase/.temp/**",
    "src/server/mia/summary-ceiling.check.ts",
    "scripts/m26-preflight-temp.mts",
    "scripts/m36-local-refusal.mjs",
    "scripts/_m47-build-apply.mjs",
  ]),
]);

export default eslintConfig;
