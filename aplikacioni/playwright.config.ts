import { defineConfig, devices } from "@playwright/test";

/**
 * End-to-end tests. By default they start the production build on port 3100
 * (run `npm run build` first). Set BASE_URL to test another deployment.
 */
const BASE_URL = process.env.BASE_URL ?? "http://localhost:3100";

export default defineConfig({
  testDir: "tests/e2e",
  timeout: 120_000,
  expect: { timeout: 15_000 },
  workers: 1,
  fullyParallel: false,
  reporter: [["list"]],
  use: { baseURL: BASE_URL, trace: "retain-on-failure", locale: "en-GB", timezoneId: "Europe/Berlin" },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"] }, testIgnore: /mobile.spec.ts/ },
    { name: "mobile", use: { ...devices["Pixel 7"] }, testMatch: /mobile\.spec\.ts/ },
  ],
  webServer: process.env.BASE_URL
    ? undefined
    : { command: "npx next start -p 3100", url: BASE_URL, reuseExistingServer: true, timeout: 120_000 },
});
