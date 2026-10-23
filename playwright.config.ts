import { defineConfig } from "@playwright/test";

const isCI = !!process.env.CI;
// Its own port, so tests never hit another app running on 3000.
const PORT = 3100;

export default defineConfig({
  testDir: "./e2e",
  globalSetup: "./e2e/global-setup.ts",
  forbidOnly: isCI,
  // One at a time: the dev server builds pages on first visit and struggles with several at once.
  workers: 1,
  timeout: 60_000,
  retries: isCI ? 1 : 0,
  // The dev server builds each page the first time it is opened, which can be slow.
  expect: { timeout: isCI ? 15_000 : 30_000 },
  reporter: isCI ? "github" : "list",
  use: {
    baseURL: `http://localhost:${PORT}`,
    trace: "on-first-retry",
  },
  projects: [
    {
      // A low-cost Android phone: 360px wide (CLAUDE.md rule 1).
      name: "android-360",
      testIgnore: "quality.spec.ts",
      use: {
        browserName: "chromium",
        viewport: { width: 360, height: 740 },
        deviceScaleFactor: 2,
        isMobile: true,
        hasTouch: true,
      },
    },
    {
      // Design quality standard: every screen at phone, tablet, laptop and desktop sizes.
      name: "quality",
      testMatch: "quality.spec.ts",
      timeout: 120_000,
      use: { browserName: "chromium" },
    },
  ],
  webServer: {
    // CI tests the real production build; locally the dev server is faster.
    command: isCI
      ? `npm run build && npm run start -- -p ${PORT}`
      : `npm run dev -- -p ${PORT}`,
    url: `http://localhost:${PORT}`,
    reuseExistingServer: !isCI,
    timeout: 180_000,
  },
});
