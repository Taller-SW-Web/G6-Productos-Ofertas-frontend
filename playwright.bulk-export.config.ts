import { defineConfig } from "@playwright/test";
import realStack from "./playwright.real.config";

export default defineConfig({
  ...realStack,
  testMatch: "bulk-export.isolated.spec.ts",
  outputDir: "test-results/bulk-export",
  reporter: [
    ["line"],
    ["json", { outputFile: "test-results/bulk-export-results.json" }],
    ["junit", { outputFile: "test-results/bulk-export-junit.xml" }],
    ["html", { outputFolder: "test-results/bulk-export-html", open: "never" }],
  ],
});
