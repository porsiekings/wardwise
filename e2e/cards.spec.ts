// Stage 5: student ID cards with QR codes.
import { readFile } from "node:fs/promises";
import { expect, test, type Page } from "@playwright/test";
import { PDFDocument } from "pdf-lib";
import { at, person, schoolHost, signInAtSchool } from "./helpers";

const NORTH = schoolHost("north");

async function asAdmin(page: Page, path: string) {
  await signInAtSchool(page, person("north", "admin"));
  await page.goto(at(NORTH, path));
}

/** Fetches from inside the browser (which knows *.localhost addresses), with its sign-in. */
async function fetchInPage(page: Page, path: string) {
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

async function openStudent(page: Page, name: string) {
  await page.goto(at(NORTH, `/students?q=${encodeURIComponent(name)}`));
  await page.getByRole("link", { name: new RegExp(name) }).click();
  await expect(page.getByRole("heading", { name, level: 1 })).toBeVisible();
}

test.describe("ID cards", () => {
  test("an admin prints a class's cards as a real PDF, front and back", async ({ page }) => {
    await asAdmin(page, "/cards");
    await expect(page.getByRole("heading", { name: "ID cards", level: 1 })).toBeVisible();
    // Cards for anyone who has none yet (for example students added by other tests).
    const make = page.getByRole("button", { name: /^Make cards for/ });
    if (await make.isVisible()) {
      await make.click();
      await expect(page.getByText(/Ready to print|already has a card/)).toBeVisible();
    }

    await page.getByRole("radio", { name: /^One class/ }).check();
    await page.getByLabel(/^Class/).selectOption({ label: "JSS 1A" });
    await page.getByRole("radio", { name: /^A4 paper/ }).check();
    const [download] = await Promise.all([
      page.waitForEvent("download"),
      page.getByRole("button", { name: "Download the cards (PDF)" }).click(),
    ]);
    expect(download.suggestedFilename()).toBe("e2e-north-id-cards-jss-1a.pdf");
    const pdf = await PDFDocument.load(await readFile(await download.path()));
    // A4 sheets of 10: one page of fronts and one of backs per sheet.
    expect(pdf.getPageCount() % 2).toBe(0);
    expect(Math.round(pdf.getPage(0).getWidth())).toBe(595);

    await page.goto(at(NORTH, "/audit"));
    await expect(page.getByText(/Ade Admin printed \d+ ID cards? for JSS 1A/).first()).toBeVisible();
  });

  test("one card prints at real card size, front then back", async ({ page }) => {
    await asAdmin(page, "/students");
    await openStudent(page, "Setup Tolu North");
    await page.getByRole("tab", { name: "ID card" }).click();
    const href = await page.getByRole("link", { name: "Card printer size" }).getAttribute("href");
    const res = await fetchInPage(page, href!);
    expect(res.type).toBe("application/pdf");
    expect(res.cache).toContain("no-store");
    const pdf = await PDFDocument.load(new Uint8Array(res.body));
    expect(pdf.getPageCount()).toBe(2);
    // 85.6 x 54 mm, the size of a bank card.
    expect(Math.round(pdf.getPage(0).getWidth())).toBe(243);
    expect(Math.round(pdf.getPage(0).getHeight())).toBe(153);
  });

  test("a lost card is blocked at once and replaced, with the reason kept", async ({ page }) => {
    await asAdmin(page, "/students");
    await openStudent(page, "Setup Femi North");
    await page.getByRole("tab", { name: "ID card" }).click();
    await expect(page.getByText(/Working since/)).toBeVisible();
    await page.getByRole("button", { name: "Replace card" }).click();
    const sheet = page.getByRole("dialog");
    await sheet.getByRole("radio", { name: "Lost" }).check();
    await sheet.getByRole("button", { name: "Block the old card and make a new one" }).click();
    await expect(page.getByText("Old card blocked. The new card is ready to print.")).toBeVisible();
    await expect(page.getByRole("heading", { name: "Earlier cards (blocked)" })).toBeVisible();
    await expect(page.getByText(/blocked .*: lost/).first()).toBeVisible();
    await expect(page.getByText(/not printed yet/)).toBeVisible();

    await page.goto(at(NORTH, "/audit"));
    await expect(page.getByText("Ade Admin blocked Setup Femi North's ID card (lost) and made a new one").first()).toBeVisible();
  });

  test("teachers can't open the ID cards page or print cards", async ({ page }) => {
    await signInAtSchool(page, person("north", "teacher"));
    await expect(page.getByRole("link", { name: "ID cards" })).toHaveCount(0);
    await page.goto(at(NORTH, "/cards"));
    await expect(page).toHaveURL(at(NORTH, "/home"));
    const res = await fetchInPage(page, "/cards/print?which=all&format=sheet");
    expect(res.status).toBe(403);
  });
});
