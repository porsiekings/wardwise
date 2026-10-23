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

export async function noSidewaysScroll(page: Page) {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);
}
