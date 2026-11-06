// npm run test:speed
// Design quality standard, point 4: Lighthouse 90+ for Performance, Accessibility
// and Best Practices on mobile. Runs on the production build, like real visitors get.
// Pages: the main page, a school's public homepage with and without photos, and the gate
// screen (Stage 6), opened by a test gate officer made fresh for each run.
//
// Owner's decision (24 October 2026): a homepage FULL OF PHOTOS needs Performance 80+ for
// now, and 90+ by Stage 10 (MVP hardening). Everything else stays at 90+.
import { spawn, spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { chromium } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";
import lighthouse from "lighthouse";

if (existsSync(".env.local")) process.loadEnvFile(".env.local");

const PORT = 3200;
const DEBUG_PORT = 9333;
const MIN_SCORE = 90;
const PAGES = [
  { name: "main page", url: `http://localhost:${PORT}/` },
  // Text only, no photos (run "npm run demo:website" first; GitHub does).
  { name: "school homepage without photos (Echelon)", url: `http://echelon.localhost:${PORT}/` },
  // Full of photos (GitHub uses drawn test photos). Raise to 90 in Stage 10.
  { name: "school homepage with photos (Samdeb)", url: `http://samdeb.localhost:${PORT}/`, minPerformance: 80 },
  // Signed in as a gate officer: the screen used every school morning.
  { name: "gate screen (Samdeb)", url: `http://samdeb.localhost:${PORT}/gate`, signedIn: true },
];
const CATEGORIES = ["performance", "accessibility", "best-practices"];
// Lighthouse imitates a mid-range phone by slowing this computer down. If the computer is
// itself slow or busy (Lighthouse "benchmark" under 1000), the Performance score is not
// trustworthy. GitHub always enforces it; a busy laptop only gets a warning for Performance.
const MIN_BENCHMARK = 1000;
const strict = !!process.env.CI;
const next = ["node_modules/next/dist/bin/next"];

// CI has just built the app for the browser tests; locally, always build fresh.
if (!(process.env.CI && existsSync(".next/BUILD_ID"))) {
  console.log("Building the production version…");
  const build = spawnSync(process.execPath, [...next, "build"], { stdio: "inherit" });
  if (build.status !== 0) process.exit(build.status ?? 1);
}

const server = spawn(process.execPath, [...next, "start", "-p", String(PORT)], { stdio: "ignore" });
let browser;
let failed = false;

try {
  await waitForServer(`http://localhost:${PORT}/`);
  // Playwright's browser, opened so Lighthouse can drive it.
  browser = await chromium.launch({ args: [`--remote-debugging-port=${DEBUG_PORT}`] });
  mkdirSync("lighthouse", { recursive: true });
  await signInGateOfficer(browser);

  for (const page of PAGES) {
    // Middle (median) of three runs, as Lighthouse recommends: one run can be thrown off
    // by the computer being busy, and taking the best run would hide real problems.
    const runs = [];
    for (let run = 0; run < 3; run++) {
      const result = await lighthouse(page.url, {
        port: DEBUG_PORT,
        output: "html",
        onlyCategories: CATEGORIES,
        logLevel: "error",
        // Keep the gate officer's sign-in between runs.
        disableStorageReset: !!page.signedIn,
      });
      const scores = Object.fromEntries(
        CATEGORIES.map((c) => [c, Math.round(result.lhr.categories[c].score * 100)]),
      );
      runs.push({ scores, report: result.report, benchmark: result.lhr.environment.benchmarkIndex });
    }
    runs.sort((x, y) => x.scores.performance - y.scores.performance);
    const best = runs[1];
    const spread = runs.map((r) => r.scores.performance).join("/");
    const file = `lighthouse/${page.name.replace(/\W+/g, "-")}.html`;
    writeFileSync(file, best.report);

    const line = CATEGORIES.map((c) => `${c} ${best.scores[c]}`).join(", ");
    const benchmark = Math.round(best.benchmark);
    const fairMachine = strict || benchmark >= MIN_BENCHMARK;
    const minimum = (c) => (c === "performance" ? (page.minPerformance ?? MIN_SCORE) : MIN_SCORE);
    const ok = CATEGORIES.every((c) => best.scores[c] >= minimum(c) || (c === "performance" && !fairMachine));
    if (!ok) failed = true;
    const label = !ok ? "FAIL" : fairMachine || best.scores.performance >= minimum("performance") ? "PASS" : "WARN";
    console.log(
      `${label}  ${page.name}: ${line}  (needs performance ${minimum("performance")}+; runs ${spread}; computer benchmark ${benchmark}; report: ${file})`,
    );
    if (label === "WARN") {
      console.log(
        `      This computer is too busy to measure speed fairly (benchmark ${benchmark}, needs ${MIN_BENCHMARK}+).
` +
          "      GitHub runs the strict speed check on every push.",
      );
    }
  }
} finally {
  await browser?.close();
  server.kill();
}

if (failed) {
  console.error(`\nEvery score must be at least ${MIN_SCORE}. Open the report to see what to fix.`);
  process.exit(1);
}

/**
 * A test gate officer at Samdeb with a new random password, signed in inside the browser
 * Lighthouse drives. Samdeb gets the demo school times if it has none, so the gate is ready.
 */
async function signInGateOfficer(browser) {
  const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SECRET_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const email = "speed-check-gate@wardwise.test";
  const password = `${randomBytes(12).toString("base64url")}7k`;
  const { data: list } = await db.auth.admin.listUsers({ page: 1, perPage: 1000 });
  let user = list.users.find((u) => u.email === email);
  if (user) await db.auth.admin.updateUserById(user.id, { password });
  else user = (await db.auth.admin.createUser({ email, password, email_confirm: true })).data.user;
  const seeded = await db.rpc("platform_seed_member", {
    p_subdomain: "samdeb",
    p_user_id: user.id,
    p_full_name: "Speed Check Gate",
    p_email: email,
    p_phone: null,
    p_role: "gate_officer",
  });
  if (seeded.error) throw new Error(`Speed check gate officer: ${seeded.error.message}`);
  await db.rpc("platform_seed_school_times", { p_subdomain: "samdeb", p_start: "07:45", p_late: "07:45", p_close: "16:00", p_close_friday: "13:00" });

  // Sign in through the real form, then copy the session into the browser's main profile,
  // which is the one Lighthouse uses.
  const context = await browser.newContext();
  const page = await context.newPage();
  await page.goto(`http://samdeb.localhost:${PORT}/sign-in`);
  await page.getByLabel("Email or phone number").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.waitForURL("**/gate");
  const cookies = await context.cookies();
  await context.close();
  const cdp = await browser.newBrowserCDPSession();
  // Session cookies (expires -1) are passed without an expiry date.
  await cdp.send("Storage.setCookies", {
    cookies: cookies.map(({ expires, ...c }) => (expires > 0 ? { ...c, expires } : c)),
  });
}

async function waitForServer(url) {
  for (let i = 0; i < 60; i++) {
    try {
      if ((await fetch(url)).ok) return;
    } catch {
      // not up yet
    }
    await new Promise((r) => setTimeout(r, 1000));
  }
  throw new Error(`The app did not start on ${url}`);
}
