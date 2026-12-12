import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: [
      "src/components/shared/*.test.tsx",
      "src/features/combos/**/*.test.ts",
      "src/features/promotions/**/*.test.tsx",
      "src/features/auth/**/*.test.ts",
      "src/features/auth/**/*.spec.ts",
      "src/features/bulk/**/*.test.ts",
      "src/features/catalog/hooks/*.spec.tsx",
      "src/features/catalog/components/*.test.tsx",
      "src/features/taxonomy/**/*.test.ts",
      "src/features/taxonomy/**/*.test.tsx",
      "src/features/inventory/hooks/useInventoryDashboardH4.spec.ts",
      "src/features/inventory/**/*.test.tsx",
      "src/features/pricing/**/*.test.tsx",
      "src/app/preferences/**/*.test.ts",
    ],
    environment: "node",
    pool: "forks",
    maxWorkers: 1,
    fileParallelism: false,
  },
});
