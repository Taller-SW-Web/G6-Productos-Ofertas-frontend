import { defineConfig } from "vitest/config";

// Pruebas puras de las preferencias del panel de Inventario. Se ejecutan con
// `npx vitest run --config src/features/inventory/services/vitest.config.ts`
// y también forman parte de `npm test` mediante `test:unit:inventory`.
export default defineConfig({
  test: {
    include: ["src/features/inventory/services/*.spec.ts"],
    environment: "node",
    pool: "forks",
    maxWorkers: 1,
    fileParallelism: false,
  },
});
