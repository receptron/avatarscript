import { defineConfig } from "vitest/config";

// Browser render tests: they start headless Chrome, so they stay out of `yarn test`.
export default defineConfig({
  test: { include: ["tests/render/**/*.test.ts"], testTimeout: 120_000, hookTimeout: 120_000 },
});
