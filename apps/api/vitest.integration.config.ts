import { defineConfig } from "vitest/config";

// Tests that talk to a real PostgreSQL database (the TEST database only).
// Run with: pnpm test:integration
export default defineConfig({
  test: {
    environment: "node",
    include: ["src/**/*.integration.test.ts"],
    // One shared database: run files one after another.
    fileParallelism: false,
    testTimeout: 20_000,
    hookTimeout: 30_000,
  },
});