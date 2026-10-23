import { randomBytes } from "node:crypto";
import { existsSync } from "node:fs";
import { ensureOwner } from "../scripts/owner.mjs";

// Creates a throwaway platform owner for the browser tests, with a fresh
// random password every run. Workers inherit these environment variables.
export default async function globalSetup() {
  if (existsSync(".env.local")) process.loadEnvFile(".env.local");

  const email = "e2e-owner@wardwise.test";
  const password = randomBytes(18).toString("base64url");
  await ensureOwner({
    url: process.env.NEXT_PUBLIC_SUPABASE_URL,
    secretKey: process.env.SUPABASE_SECRET_KEY,
    email,
    password,
    fullName: "Browser test owner",
  });
  process.env.E2E_OWNER_EMAIL = email;
  process.env.E2E_OWNER_PASSWORD = password;

  // The dev server builds each page the first time it is opened, which can take
  // 20 seconds on a busy laptop. Open every page once now, so tests measure the app,
  // not the build. (CI tests the production build, where pages are ready in advance.)
  if (!process.env.CI) {
    const pages = [
      "http://localhost:3100/",
      "http://samdeb.localhost:3100/",
      "http://console.localhost:3100/sign-in",
      "http://console.localhost:3100/",
      "http://console.localhost:3100/schools/new",
      "http://console.localhost:3100/schools/00000000-0000-0000-0000-000000000000",
      "http://console.localhost:3100/log",
    ];
    for (const url of pages) await fetch(url).catch(() => undefined);
  }
}
