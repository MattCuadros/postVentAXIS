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
    "out/**",
    "build/**",
    "next-env.d.ts",
    // Repositorios de trabajo adicionales y artefactos no relevantes para la app.
    ".git/**",
    ".worktrees/**",
    "test-results/**",
    // Informe de Playwright: si queda de una corrida anterior (p. ej. una prueba inestable), no se revisa.
    "playwright-report/**",
    "coverage/**",
    // Worker de pdfjs-dist copiado tal cual desde node_modules (código de terceros minificado).
    "public/pdf.worker.min.mjs",
    "public/pdfjs-wasm/**",
    "**/*.min.*",
  ]),
]);

export default eslintConfig;
