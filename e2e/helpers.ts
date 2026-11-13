import { expect, type Page } from "@playwright/test";
import { totp } from "./totp";

// Every web address points at the test server on port 3100.
export const PORT = 3100;
export const ROOT = "localhost";
export const CONSOLE = `console.${ROOT}`;
export const at = (host: string, path = "/") => `http://${host}:${PORT}${path}`;

export async function signInAsOwner(page: Page) {
  await page.goto(at(CONSOLE, "/sign-in"));
  await page.getByLabel("Email").fill(process.env.E2E_OWNER_EMAIL!);
  await page.getByLabel("Password").fill(process.env.E2E_OWNER_PASSWORD!);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByRole("heading", { name: "Schools" })).toBeVisible();
}

/** totp: the authenticator secret of proprietors and school admins (two-step, Stage 10). */
export type TestPerson = { name: string; login: string; password: string; school: "north" | "south"; totp?: string };

/** North's test parent (a mother of two), who signs in with her phone number. */
export const testParent = (): TestPerson => JSON.parse(process.env.E2E_PARENT!) as TestPerson;

/** A test person from global-setup, by school and role. */
export function person(school: "north" | "south", role: "proprietor" | "admin" | "teacher" | "gate"): TestPerson {
  const people = JSON.parse(process.env.E2E_PEOPLE!) as TestPerson[];
  const found = people.filter((p) => p.school === school)[
    { proprietor: 0, admin: 1, teacher: 2, gate: 3 }[role]
  ];
  return found;
}

export const schoolHost = (school: "north" | "south") => `e2e-${school}.${ROOT}`;

/**
 * Signs in at a school's own address and waits for the first page: the home page, or the
 * gate screen for gate officers (FR-5.1).
 */
export async function signInAtSchool(page: Page, who: TestPerson, login = who.login) {
  await page.goto(at(schoolHost(who.school), "/sign-in"));
  await page.getByLabel("Email or phone number").fill(login);
  await page.getByLabel("Password").fill(who.password);
  await page.getByRole("button", { name: "Sign in" }).click();
  // A gate officer passes through /home on the way to /gate: wait for where they settle.
  const first = who.name.split(" ")[0];
  await expect(
    page.locator(`html[data-gate-ready], h1:has-text("${first}"), h1:has-text("Enter your code")`).first(),
  ).toBeAttached();
  // Proprietors and school admins: the code from their authenticator app (Stage 10).
  if (page.url().includes("/two-step") && who.totp) {
    await enterTwoStepCode(page, who.totp);
    await expect(page.locator(`h1:has-text("${first}")`).first()).toBeAttached();
  }
  if (page.url().includes("/gate")) {
    await expect(page.getByText(who.name)).toBeVisible();
    // The handheld scanner listener is ready.
    await expect(page.locator("html[data-gate-ready]")).toBeAttached();
  } else {
    await expect(page.getByRole("heading", { level: 1 })).toContainText(who.name.split(" ")[0]);
  }
}

/** Types the authenticator code on the two-step page. */
export async function enterTwoStepCode(page: Page, secret: string) {
  await page.getByLabel("6-digit code").fill(totp(secret));
  await page.getByRole("button", { name: "Sign in" }).click();
}

/** Requests a page from inside the signed-in browser (the test runner can't reach *.localhost). */
export async function fetchInPage(page: Page, path: string) {
  return page.evaluate(async (url) => {
    const res = await fetch(url);
    return {
      status: res.status,
      type: res.headers.get("content-type"),
      cache: res.headers.get("cache-control"),
      body: Array.from(new Uint8Array(await res.arrayBuffer())),
    };
  }, path);
}

export async function noSidewaysScroll(page: Page) {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);
}
