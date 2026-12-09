import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: [
      "src/features/pricing/adapters/*.spec.ts",
      "src/features/pricing/hooks/*.test.tsx",
    ],
    environment: "node",
    pool: "forks",
    maxWorkers: 1,
    fileParallelism: false,
  },
});
