import { defineConfig } from "@playwright/test";
import realStack from "./playwright.real.config";

const webServer = realStack.webServer;
if (!webServer || Array.isArray(webServer)) throw new Error("Falta el servidor del laboratorio Bulk.");

export default defineConfig({
  ...realStack,
  testMatch: "bulk-preadmission.disabled.spec.ts",
  outputDir: "test-results/bulk-preadmission",
  reporter: [
    ["line"],
    ["json", { outputFile: "test-results/bulk-preadmission-results.json" }],
    ["junit", { outputFile: "test-results/bulk-preadmission-junit.xml" }],
    ["html", { outputFolder: "test-results/bulk-preadmission-html", open: "never" }],
  ],
  webServer: {
    ...webServer,
    env: { ...webServer.env, G6_TEST_DISABLE_INTERNAL_BULK_EXPORT: "1" },
  },
});
