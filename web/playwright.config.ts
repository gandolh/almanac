import { defineConfig } from "@playwright/test";

const PORT = Number(process.env.E2E_PORT ?? 5177);
const BASE = "/almanac/";

export default defineConfig({
  testDir: "e2e",
  fullyParallel: true,
  forbidOnly: true,
  retries: 0,
  workers: 2,
  reporter: [["list"]],
  use: {
    baseURL: `http://localhost:${PORT}${BASE}`,
    locale: "en-GB",
    timezoneId: "Europe/Bucharest",
    viewport: { width: 1280, height: 800 },
    trace: "retain-on-failure",
  },
  projects: [
    { name: "light", use: { colorScheme: "light", storageState: undefined }, metadata: { theme: "light" } },
    { name: "dark", use: { colorScheme: "dark" }, metadata: { theme: "dark" } },
    { name: "system", use: { colorScheme: "dark" }, metadata: { theme: "system" } },
  ],
  webServer: {
    command: `npx vite --port ${PORT} --strictPort`,
    url: `http://localhost:${PORT}${BASE}`,
    reuseExistingServer: true,
    timeout: 60_000,
  },
});
