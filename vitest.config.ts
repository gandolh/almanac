import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["*/src/**/*.test.{ts,tsx}"],
    pool: "forks",
    execArgv: ["--no-experimental-webstorage"],
    testTimeout: 30_000,
    hookTimeout: 30_000,
  },
});
