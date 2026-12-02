import { defineConfig } from "@playwright/test";
const port = Number(process.env.PLAYWRIGHT_PORT ?? 5173);
if (!Number.isInteger(port) || port < 1024 || port > 65535) throw new Error("PLAYWRIGHT_PORT inválido.");
export default defineConfig({
  testDir: "./tests",
  testMatch: "**/*.spec.ts",
  testIgnore: ["**/bulk-http-real.spec.ts", "**/e2e-real/**"],
  fullyParallel: false,
  workers: process.env.CI ? 1 : 2,
  retries: 0,
  use: {
    baseURL: `http://127.0.0.1:${port}`,
    browserName: "chromium",
    headless: true,
    viewport: { width: 1440, height: 900 },
    trace: "retain-on-failure",
    video: "off",
    screenshot: "only-on-failure",
  },
  webServer: {
    command: `npm run dev -- --port ${port} --strictPort`,
    ...(process.env.G6_PERF_APP_ROOT ? { cwd: process.env.G6_PERF_APP_ROOT } : {}),
    url: `http://127.0.0.1:${port}`,
    env: { G6_TEST_VITE_PORT: String(port) },
    reuseExistingServer: !process.env.CI && !process.env.PLAYWRIGHT_PORT,
  },
});
