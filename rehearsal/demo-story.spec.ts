// npm run rehearse   (laptop only; not part of GitHub's tests)
// Step 11: the Samdeb demo story, run on the laptop's copy of Samdeb, with a screenshot of each
// step at phone and laptop size in rehearsal/shots/ (never saved to Git). The proprietor and admin
// parts need a two-step code from an authenticator app, so they're rehearsed by hand online.
// Afterwards run `npm run demo:reset` to put Samdeb back to the start.
import { readFileSync } from "node:fs";
import { parseEnv } from "node:util";
import { createClient } from "@supabase/supabase-js";
import { expect, test, type Page } from "@playwright/test";

const PORT = 3100;
const SAMDEB = `http://samdeb.localhost:${PORT}`;
const SIZES = { phone: { width: 360, height: 780 }, laptop: { width: 1280, height: 860 } } as const;

/** Sample sign-ins from demo-accounts.local.md (laptop only, never in Git). */
function login(role: string) {
  const row = readFileSync("demo-accounts.local.md", "utf8")
    .split("\n")
    .find((l) => l.startsWith(`| samdeb | ${role} |`));
  if (!row) throw new Error(`No samdeb ${role} in demo-accounts.local.md: run the demo scripts first.`);
  const cells = row.split("|").map((c) => c.trim().replace(/`/g, ""));
  return { name: cells[3], login: cells[4], password: cells[5] };
}

async function signIn(page: Page, role: string) {
  const who = login(role);
  await page.goto(`${SAMDEB}/sign-in`);
  await page.getByLabel("Email or phone number").fill(who.login);
  await page.getByLabel("Password").fill(who.password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.waitForURL((u) => !u.pathname.startsWith("/sign-in"));
  return who;
}

let shot = 0;
async function snap(page: Page, name: string) {
  await page.waitForLoadState("networkidle").catch(() => {});
  shot += 1;
  await page.screenshot({ path: `rehearsal/shots/${String(shot).padStart(2, "0")}-${name}.png`, fullPage: true });
}

/** The card code of the sample parent's eldest child at Samdeb, read with the laptop's setup key. */
async function cardCode(studentName: string) {
  const env = parseEnv(readFileSync(".env.local", "utf8"));
  const db = createClient(env.NEXT_PUBLIC_SUPABASE_URL!, env.SUPABASE_SECRET_KEY!, { auth: { persistSession: false } });
  const { data: kid } = await db.from("student").select("id").eq("full_name", studentName).limit(1).single();
  const { data: card } = await db.from("card_token").select("token").eq("student_id", kid!.id).eq("status", "active").single();
  return card!.token as string;
}

test.describe.configure({ mode: "serial" });
test.setTimeout(180_000);

for (const [size, viewport] of Object.entries(SIZES)) {
  test.describe(`at ${size} size`, () => {
    test.use({ viewport });

    test("1. Samdeb's website", async ({ page }) => {
      await page.goto(SAMDEB);
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      await snap(page, `${size}-website-home`);
      await page.goto(`${SAMDEB}/admissions`);
      await snap(page, `${size}-website-admissions`);
    });

    test("4. The gate checks a child in, ignores a repeat, and the parent is told", async ({ page }) => {
      test.skip(size === "laptop", "The gate is a phone.");
      await signIn(page, "gate officer");
      await expect(page.locator("html[data-gate-ready]")).toBeAttached();
      await snap(page, `${size}-gate-ready`);
      const code = await cardCode("Yusuf Adeyemi");
      await page.keyboard.type(code, { delay: 5 });
      await page.keyboard.press("Enter");
      await expect(page.locator("#gate-result").getByText(/Checked in|Already scanned|Checked out|Already left/).first()).toBeVisible();
      await snap(page, `${size}-gate-scanned`);
      await page.keyboard.type(code, { delay: 5 });
      await page.keyboard.press("Enter");
      await expect(page.locator("#gate-result").getByText(/Already scanned|Already left|Checked out/).first()).toBeVisible();
      await snap(page, `${size}-gate-repeat`);
    });

    test("5. The parent: children, attendance, results, chat, photo", async ({ page }) => {
      await signIn(page, "parent");
      await expect(page.getByRole("heading", { level: 1 })).toContainText("Funke");
      await snap(page, `${size}-parent-home`);
      await page.getByRole("link", { name: /Ifeoma Adeyemi: academics and results/ }).click();
      await expect(page.getByRole("heading", { name: "Ifeoma's academics", level: 1 })).toBeVisible();
      await snap(page, `${size}-parent-child`);
      await page.goto(`${SAMDEB}/chats`);
      await snap(page, `${size}-parent-chats`);
      await page.getByRole("link", { name: /Funmi Adeyemi/ }).first().click();
      await expect(page.getByText(/fractions test/)).toBeVisible();
      await snap(page, `${size}-parent-chat`);
      await page.goto(`${SAMDEB}/my-profile`);
      await snap(page, `${size}-parent-profile`);
    });

    test("6. The teacher sees the Mathematics exam still to enter", async ({ page }) => {
      await signIn(page, "teacher");
      await snap(page, `${size}-teacher-home`);
      await page.goto(`${SAMDEB}/scores`);
      await page.getByLabel("Subject and class").selectOption({ label: "Mathematics, JSS 3A" });
      await page.getByRole("button", { name: "Open" }).click();
      await expect(page.getByLabel(/Yusuf Adeyemi: exam out of 60/)).toHaveValue("");
      await snap(page, `${size}-teacher-score-sheet`);
    });
  });
}
