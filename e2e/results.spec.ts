// Step 8: academics and results at 360px. The Mathematics teacher enters Tolu's scores; the class
// teacher writes a comment; the parent sees only CA before publishing; the admin publishes; the
// parent sees the full result and can download it as a PDF.
import { expect, test } from "@playwright/test";
import { at, fetchInPage, person, schoolHost, signInAtSchool, testParent } from "./helpers";

const NORTH = schoolHost("north");
const TOLU = "Setup Tolu North";

test.describe.serial("results", () => {
  test("the Mathematics teacher enters Tolu's scores", async ({ page }) => {
    await signInAtSchool(page, person("north", "teacher"));
    await page.goto(at(NORTH, "/scores"));
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Scores");
    await page.getByLabel("Subject and class").selectOption({ label: "Mathematics, JSS 1A" });
    await page.getByRole("button", { name: "Open" }).click();
    await expect(page.getByText(/^Mathematics, JSS 1A, \w+ term$/)).toBeVisible();

    await page.getByLabel(`${TOLU}: CA out of 40`).fill("35");
    await page.getByLabel(`${TOLU}: exam out of 60`).fill("45");
    await page.getByLabel(`${TOLU}: exam out of 60`).blur();
    const row = page.getByRole("listitem").filter({ hasText: TOLU });
    await expect(row.getByText("Saved")).toBeVisible();
    await expect(row).toContainText("80");
    await expect(row).toContainText("A1");

    // Too high is caught before saving.
    await page.getByLabel(`${TOLU}: CA out of 40`).fill("41");
    await expect(row).toContainText("CA is out of 40 and the exam out of 60.");
    await page.getByLabel(`${TOLU}: CA out of 40`).fill("35");
  });

  test("the class teacher writes Tolu's comment", async ({ page }) => {
    await signInAtSchool(page, person("north", "teacher"));
    await page.goto(at(NORTH, "/results"));
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("JSS 1A results");
    const card = page.getByRole("listitem").filter({ hasText: TOLU });
    await card.getByRole("button", { name: "Comments" }).click();
    const sheet = page.getByRole("dialog");
    await sheet.getByLabel("Class teacher's comment").fill("A hardworking and cheerful pupil.");
    await sheet.getByRole("button", { name: "Save" }).first().click();
    await expect(sheet.getByText("Saved").first()).toBeVisible();
  });

  test("before publishing, the parent sees only CA", async ({ page }) => {
    await signInAtSchool(page, testParent());
    await page.getByRole("link", { name: `${TOLU}: academics and results` }).click();
    await expect(page.getByText("No results yet")).toBeVisible();
    await expect(page.getByRole("listitem").filter({ hasText: "Mathematics" })).toContainText("35");
    await expect(page.getByText("Exam scores, grades and position come with the published result.")).toBeVisible();
    await expect(page.getByRole("listitem").filter({ hasText: "Mathematics" })).not.toContainText("45");
  });

  test("the admin publishes JSS 1A", async ({ page }) => {
    await signInAtSchool(page, person("north", "admin"));
    await page.goto(at(NORTH, "/results"));
    await page.getByRole("link", { name: /JSS 1A/ }).first().click();
    await page.getByRole("button", { name: "Publish" }).click();
    await page.getByRole("dialog").getByRole("button", { name: "Publish JSS 1A" }).click();
    await expect(page.getByRole("status").filter({ hasText: "Published." })).toBeVisible();
    await page.goto(at(NORTH, "/audit"));
    await expect(page.getByText(/published the .* term result for JSS 1A/).first()).toBeVisible();
  });

  test("the parent sees the full result and downloads the PDF", async ({ page }) => {
    await signInAtSchool(page, testParent());
    await page.getByRole("link", { name: `${TOLU}: academics and results` }).click();
    await page.getByRole("link", { name: /term result/ }).first().click();
    await expect(page.getByText("A hardworking and cheerful pupil.")).toBeVisible();
    await expect(page.getByRole("listitem").filter({ hasText: "Mathematics" })).toContainText("A1");

    const href = await page.getByRole("link", { name: "Download the result (PDF)" }).getAttribute("href");
    const pdf = await fetchInPage(page, href!);
    expect(pdf.status).toBe(200);
    expect(pdf.type).toBe("application/pdf");
  });
});
