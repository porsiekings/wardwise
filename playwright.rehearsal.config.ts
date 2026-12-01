import { defineConfig } from "@playwright/test";

// npm run rehearse: the demo story on the laptop's Samdeb (step 11). Needs `npm run build` and
// `npm run start -- -p 3100` running first. Not part of GitHub's tests.
export default defineConfig({
  testDir: "./rehearsal",
  workers: 1,
  timeout: 180_000,
  expect: { timeout: 30_000 },
  reporter: "list",
  use: { browserName: "chromium", deviceScaleFactor: 2 },
});
