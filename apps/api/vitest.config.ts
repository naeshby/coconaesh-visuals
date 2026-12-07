import { configDefaults, defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    environment: "node",
    include: ["src/**/*.test.ts"],
    // Integration tests need a real database. They run with `pnpm test:integration`.
    exclude: [...configDefaults.exclude, "src/**/*.integration.test.ts"],
  },
});