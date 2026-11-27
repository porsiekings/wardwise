// Step 6: staff profiles at 360px. The admin keeps the subject list, gives a teacher Mathematics
// in two classes and adds a certificate; opening it is in the audit log. The teacher sees what
// they teach, and can't reach certificates.
import { expect, test } from "@playwright/test";
import { at, person, schoolHost, signInAtSchool } from "./helpers";

const NORTH = schoolHost("north");
const TEACHER = () => person("north", "teacher");

test.describe.serial("staff profiles", () => {
  test("the admin sets up subjects, gives a teacher Mathematics, and adds a certificate", async ({ page }) => {
    await signInAtSchool(page, person("north", "admin"));

    // The subject list.
    await page.goto(at(NORTH, "/settings/subjects"));
    const start = page.getByRole("button", { name: "Start with the usual subjects" });
    // Wait for the page: either the empty list's Start button, or the list's heading ("28 subjects").
    await expect(start.or(page.getByRole("heading", { level: 2, name: /^\d+ subjects?$/ }))).toBeVisible();
    if (await start.isVisible()) {
      await start.click();
      await expect(page.getByRole("status").filter({ hasText: "subjects added" })).toBeVisible();
    }
    await expect(page.getByRole("listitem").filter({ hasText: /^Mathematics/ }).first()).toBeVisible();
    const own = `Music ${Date.now().toString(36)}`;
    // The add form is the last on the page (each row's Change sheet has its own, hidden until opened).
    await page.getByLabel("Subject").last().fill(own);
    await page.getByRole("button", { name: "Add the subject" }).click();
    await expect(page.getByRole("status").filter({ hasText: "Subject added." })).toBeVisible();
    await expect(page.getByRole("listitem").filter({ hasText: own })).toBeVisible();
    // Remove it again (the sheet warns first).
    await page.getByRole("listitem").filter({ hasText: own }).getByRole("button", { name: "Change" }).click();
    await page.getByRole("dialog").getByRole("button", { name: `Remove ${own}` }).click();
    await expect(page.getByRole("status").filter({ hasText: "Subject removed" })).toBeVisible();

    // The teacher's profile: Mathematics in JSS 1A and JSS 1B.
    await page.goto(at(NORTH, "/people"));
    await page.getByRole("link", { name: new RegExp(TEACHER().name) }).first().click();
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(TEACHER().name);
    await page.getByRole("button", { name: "Assign a subject" }).click();
    const sheet = page.getByRole("dialog");
    await sheet.getByLabel("Subject").selectOption({ label: "Mathematics" });
    await sheet.getByLabel("JSS 1A", { exact: true }).check();
    await sheet.getByLabel("JSS 1B", { exact: true }).check();
    await sheet.getByRole("button", { name: "Save" }).click();
    await expect(page.getByRole("status").filter({ hasText: "Subjects saved." })).toBeVisible();
    const maths = page.getByRole("listitem").filter({ hasText: "Mathematics" });
    await expect(maths).toContainText("JSS 1A, JSS 1B");

    // A certificate with a PDF; opening it is logged.
    await page.getByRole("link", { name: /on file|None added yet/ }).click();
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Certificates");
    await page.getByRole("button", { name: /^Add/ }).first().click();
    const form = page.getByRole("dialog");
    const title = `B.Ed. Mathematics ${Date.now().toString(36)}`;
    await form.getByLabel("Name of the certificate").fill(title);
    await form.getByLabel("Year (optional)").fill("2015");
    await form.getByLabel("The document (optional)").setInputFiles({
      name: "certificate.pdf",
      mimeType: "application/pdf",
      buffer: Buffer.from("%PDF-1.4\n1 0 obj << /Type /Catalog >> endobj\ntrailer << /Root 1 0 R >>\n%%EOF\n"),
    });
    await form.getByRole("button", { name: "Add the certificate" }).click();
    await expect(page.getByRole("status").filter({ hasText: "Certificate saved." })).toBeVisible();
    const row = page.getByRole("listitem").filter({ hasText: title });
    // The new tab fetches a short-lived link to the private document (a test browser downloads
    // a PDF rather than showing it, so the request is what's checked).
    const fetched = page.context().waitForEvent("request", (r) => r.url().includes("/staff-records/"));
    await row.getByRole("button", { name: `Open ${title}` }).click();
    expect((await fetched).url()).toContain("token=");

    await page.goto(at(NORTH, "/audit"));
    await expect(page.getByText(`opened ${TEACHER().name}'s certificate "${title}"`).first()).toBeVisible();
    await expect(page.getByText(`looked at ${TEACHER().name}'s certificates`).first()).toBeVisible();

    // Tidy up: remove the certificate and its document.
    await page.goBack();
    await page.getByRole("listitem").filter({ hasText: title }).getByRole("button", { name: "Remove" }).click();
    await page.getByRole("dialog").getByRole("button", { name: "Remove it" }).click();
    await expect(page.getByRole("status").filter({ hasText: "Certificate removed" })).toBeVisible();
  });

  test("the teacher sees what they teach, and can't open certificates", async ({ page }) => {
    await signInAtSchool(page, TEACHER());
    await expect(page.getByRole("heading", { name: "You teach" })).toBeVisible();
    await expect(page.getByRole("listitem").filter({ hasText: "Mathematics" })).toContainText("JSS 1A, JSS 1B");

    await page.goto(at(NORTH, "/profile"));
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("My profile");
    await expect(page.getByRole("listitem").filter({ hasText: "Mathematics" })).toContainText("JSS 1A, JSS 1B");
    await expect(page.getByText("Certificates")).toHaveCount(0);

    // Not even through the address bar: People (and every profile and certificate under it) sends them home.
    await page.goto(at(NORTH, "/people"));
    await expect(page).toHaveURL(/\/home$/);
  });
});
