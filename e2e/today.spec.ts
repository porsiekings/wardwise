// Stage 9: the admin's live Today dashboard, the Settings page, the student list export, a
// parent's view of their child today, and the owner console's usage panel. 360px phone.
import { readSheet } from "read-excel-file/node";
import { expect, test, type Page } from "@playwright/test";
import { at, CONSOLE, fetchInPage, person, schoolHost, signInAsOwner, signInAtSchool, testParent } from "./helpers";

const NORTH = schoolHost("north");
type GateStudent = { id: string; name: string; token: string };
const students = () => (JSON.parse(process.env.E2E_GATE!) as { students: Record<"twofail" | "familyday", GateStudent> }).students;

async function scanAsGate(page: Page, token: string) {
  await page.context().clearCookies();
  await signInAtSchool(page, person("north", "gate"));
  await page.keyboard.type(token, { delay: 5 });
  await page.keyboard.press("Enter");
  await expect(page.locator("#gate-result").getByText(/Checked in|Already/).first()).toBeVisible();
  await page.context().clearCookies();
}

test.describe("today and settings", () => {
  test("the admin's home shows the live morning, including messages that failed", async ({ page }) => {
    // A parent whose practice WhatsApp and SMS both always fail (number ending 98).
    await scanAsGate(page, students().twofail.token);
    await signInAtSchool(page, person("north", "admin"));
    const rightNow = page.getByRole("region", { name: "Right now" });
    await expect(rightNow).toBeVisible();
    await expect(rightNow.getByText("Live")).toBeVisible();
    await expect(rightNow.getByText(/^Last scan (just now|\d+ minutes? ago) at Main gate\.$/)).toBeVisible();
    // Sending and retrying happen just after the scan; reload until the failure shows.
    await expect(async () => {
      await page.reload();
      await expect(page.getByRole("link", { name: /parent messages? failed today/ })).toBeVisible({ timeout: 2000 });
    }).toPass({ timeout: 45_000, intervals: [1000, 2000, 3000] });
    await page.getByRole("link", { name: /parent messages? failed today/ }).click();
    await expect(page).toHaveURL(/\/messages\?status=failed/);
    await expect(page.getByRole("listitem").filter({ hasText: students().twofail.name }).first()).toBeVisible();
  });

  test("every school setting is on one Settings page, with links to change them", async ({ page }) => {
    await signInAtSchool(page, person("north", "admin"));
    await page.goto(at(NORTH, "/settings"));
    await expect(page.getByRole("heading", { name: "Settings", level: 1 })).toBeVisible();
    for (const name of ["School times", "Terms and holidays", "School year and classes", "Message wording", "Monthly message limit", "Automatic absence alerts"]) {
      await expect(page.getByRole("link", { name: new RegExp(`^${name}`) })).toBeVisible();
    }
    await expect(page.getByText(/^Starts 0:00, late after 0:01, closes 23:59/)).toBeVisible();
    await expect(page.getByText(/The name, short name and colour are set by Wardwise/)).toBeVisible();
    await page.getByRole("link", { name: /^School times/ }).click();
    await expect(page).toHaveURL(/\/settings\/times$/);
    await page.getByRole("link", { name: "Back to settings" }).first().click();
    await expect(page).toHaveURL(/\/settings$/);
  });

  test("the student list downloads as Excel with parents and consent, and is logged", async ({ page }) => {
    await signInAtSchool(page, person("north", "admin"));
    await page.goto(at(NORTH, "/students"));
    const href = await page.getByRole("link", { name: "Download this list (Excel)" }).getAttribute("href");
    const file = await fetchInPage(page, href!);
    expect(file.type).toContain("spreadsheetml");
    expect(file.cache).toContain("no-store");
    const rows = await readSheet(Buffer.from(file.body));
    const header = rows.find((r) => r[0] === "Student")!;
    expect(header).toEqual(expect.arrayContaining(["Main parent", "Phone", "Consent"]));
    const tolu = rows.find((r) => r[0] === "Setup Tolu North")!;
    expect(tolu).toContain("+2348000003001");
    await page.goto(at(NORTH, "/audit"));
    await expect(page.getByText(/Ade Admin downloaded the student list \(\d+ students\)/).first()).toBeVisible();
  });

  test("a parent sees where their child is today", async ({ page }) => {
    const child = students().familyday;
    await scanAsGate(page, child.token);
    await signInAtSchool(page, testParent());
    const card = page.getByRole("listitem").filter({ hasText: child.name });
    await expect(card.getByText(/^In school since \d{1,2}:\d{2} [ap]m( \(late\))?$/)).toBeVisible();
  });

  test("the owner console shows a school's usage as counts, and logs the look", async ({ page }) => {
    await signInAsOwner(page);
    await page.getByRole("link", { name: /E2E North College/ }).click();
    const usage = page.getByRole("region", { name: "Usage" });
    await expect(usage.getByText("Students at school")).toBeVisible();
    await expect(usage.getByText("Gate scans this month")).toBeVisible();
    await page.goto(at(CONSOLE, "/log"));
    await expect(page.getByText("Looked at a school's usage").first()).toBeVisible();
  });
});
