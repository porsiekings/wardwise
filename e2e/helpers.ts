import { expect, type Page } from "@playwright/test";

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

export type TestPerson = { name: string; login: string; password: string; school: "north" | "south" };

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

/** Signs in at a school's own address and waits for the home page. */
export async function signInAtSchool(page: Page, who: TestPerson, login = who.login) {
  await page.goto(at(schoolHost(who.school), "/sign-in"));
  await page.getByLabel("Email or phone number").fill(login);
  await page.getByLabel("Password").fill(who.password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/\/home/);
  await expect(page.getByRole("heading", { level: 1 })).toContainText(who.name.split(" ")[0]);
}

export async function noSidewaysScroll(page: Page) {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);
}
