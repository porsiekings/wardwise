// Stage 8: attendance and reports (PRD 6.7), on a 360px Android phone. Dates are fixed school
// days in the test school's first term (the week of 2 November 2026), so the tests pass on any day.
import { readSheet } from "read-excel-file/node";
import { PDFDocument } from "pdf-lib";
import { expect, test } from "@playwright/test";
import { at, fetchInPage, person, schoolHost, signInAtSchool, testParent } from "./helpers";

const NORTH = schoolHost("north");
type GateStudent = { id: string; name: string; token: string };
const students = () => (JSON.parse(process.env.E2E_GATE!) as { students: Record<"absent" | "inout", GateStudent> }).students;

test.describe("attendance and reports", () => {
  test("the office adds a holiday to the school calendar, and removes it", async ({ page }) => {
    await signInAtSchool(page, person("north", "admin"));
    await page.goto(at(NORTH, "/settings/calendar"));
    await expect(page.getByRole("heading", { name: /^Terms/ })).toBeVisible();
    const name = `Test holiday ${Date.now().toString(36)}`;
    await page.getByLabel("Day", { exact: true }).fill("2027-02-15");
    await page.getByLabel(/^Name/).fill(name);
    await page.getByRole("button", { name: "Add the day" }).click();
    await expect(page.getByText("Day saved. Nobody is marked absent on it.")).toBeVisible();
    const row = page.getByRole("listitem").filter({ hasText: name });
    await expect(row.getByText("Mon 15 Feb 2027")).toBeVisible();
    await row.getByRole("button", { name: "Remove" }).click();
    await expect(page.getByText("Day removed. It's a school day again.")).toBeVisible();
    await expect(page.getByRole("listitem").filter({ hasText: name })).toHaveCount(0);
  });

  test("an excused absence shows on the student's attendance and in their report", async ({ page }) => {
    const s = students().absent;
    await signInAtSchool(page, person("north", "admin"));
    await page.goto(at(NORTH, `/students/${s.id}?tab=attendance&month=2026-11`));
    await expect(page.getByRole("heading", { name: "November 2026" })).toBeVisible();
    await page.getByRole("button", { name: "Excuse an absence" }).click();
    const sheet = page.getByRole("dialog");
    await sheet.getByLabel("First day", { exact: true }).fill("2026-11-02");
    await sheet.getByLabel(/^Last day/).fill("2026-11-02");
    await sheet.getByLabel(/^Reason/).fill("Sick, mother called");
    await sheet.getByRole("button", { name: "Excuse the absence" }).click();
    await expect(page.getByText("Absence excused. It shows in every report.")).toBeVisible();

    await page.goto(at(NORTH, `/students/${s.id}?tab=attendance&month=2026-11`));
    await expect(page.getByRole("listitem", { name: "Mon 2 Nov 2026: Excused (Sick, mother called)" })).toBeVisible();
    await expect(page.getByText("Sick, mother called").first()).toBeVisible();

    await page.goto(at(NORTH, `/reports?student=${s.id}&range=custom&from=2026-11-02&to=2026-11-03`));
    await expect(page.getByRole("heading", { name: `${s.name} attendance`, level: 1 })).toBeVisible();
    const monday = page.getByRole("listitem").filter({ hasText: "Mon 2 Nov 2026" });
    await expect(monday.getByText("Excused", { exact: true })).toBeVisible();
    await expect(monday.getByText("Excused: Sick, mother called")).toBeVisible();
    await expect(page.getByRole("listitem").filter({ hasText: "Tue 3 Nov 2026" }).getByText("Absent", { exact: true })).toBeVisible();
  });

  test("a class report shows each student and downloads as Excel and PDF, logged", async ({ page }) => {
    await signInAtSchool(page, person("north", "admin"));
    await page.goto(at(NORTH, "/reports"));
    await page.getByLabel("Class", { exact: true }).selectOption({ label: "JSS 2A" });
    await page.getByLabel("From", { exact: true }).fill("2026-11-02");
    await page.getByLabel("To", { exact: true }).fill("2026-11-06");
    await page.getByRole("button", { name: "Show the report" }).click();
    await expect(page.getByRole("heading", { name: "JSS 2A attendance", level: 1 })).toBeVisible();
    await expect(page.getByText("Mon 2 Nov 2026 to Fri 6 Nov 2026")).toBeVisible();
    // Listed under "Each student" (and, never having arrived, also among repeat absentees).
    await expect(page.getByRole("link", { name: new RegExp(students().absent.name) }).first()).toBeVisible();

    const excel = await fetchInPage(page, (await page.getByRole("link", { name: "Excel" }).getAttribute("href"))!);
    expect(excel.type).toContain("spreadsheetml");
    expect(excel.cache).toContain("no-store");
    const sheet = await readSheet(Buffer.from(excel.body));
    expect(String(sheet[0][0])).toBe("E2E North College: JSS 2A attendance");
    const header = sheet.find((r) => r[0] === "Student")!;
    expect(header).toContain("Attendance");
    expect(sheet.some((r) => r[0] === students().absent.name)).toBe(true);

    const pdf = await fetchInPage(page, (await page.getByRole("link", { name: "PDF" }).getAttribute("href"))!);
    expect(pdf.type).toBe("application/pdf");
    expect((await PDFDocument.load(new Uint8Array(pdf.body))).getPageCount()).toBeGreaterThanOrEqual(1);

    await page.goto(at(NORTH, "/audit"));
    await expect(page.getByText("Ade Admin downloaded a report: JSS 2A attendance (2026-11-02 to 2026-11-06)").first()).toBeVisible();
  });

  test("a teacher sees reports for their own class only", async ({ page }) => {
    const other = students().inout; // in JSS 2A, which Tayo Teacher doesn't lead
    await signInAtSchool(page, person("north", "teacher"));
    await page.goto(at(NORTH, "/my-class"));
    await page.getByRole("link", { name: "Class report" }).click();
    await expect(page.getByRole("heading", { name: "JSS 1A attendance", level: 1 })).toBeVisible();
    const options = await page.getByLabel("Class", { exact: true }).locator("option").allTextContents();
    expect(options).toEqual(["JSS 1A"]);

    // Another class's student: nothing of theirs is shown.
    await page.goto(at(NORTH, `/reports?student=${other.id}&range=custom&from=2026-11-02&to=2026-11-06`));
    await expect(page.getByText("No school days in these dates")).toBeVisible();
    const excel = await fetchInPage(page, `/reports/export?student=${other.id}&range=custom&from=2026-11-02&to=2026-11-06&format=xlsx`);
    const rows = await readSheet(Buffer.from(excel.body));
    // No day lines: no marks at all for a student outside the teacher's class.
    expect(rows.some((r) => ["Present", "Late", "Absent", "Excused"].includes(String(r[1])))).toBe(false);
  });
});

// Step 11: a parent sees their child's attendance this term on the child's page.
test.describe("a parent's view of attendance", () => {
  test("the child's page shows this term's days in, late and absent, and the last school days", async ({ page }) => {
    await signInAtSchool(page, testParent());
    const { childId } = testParent() as unknown as { childId: string };
    await page.goto(at(schoolHost("north"), `/children/${childId}`));
    await expect(page.getByRole("heading", { name: "Attendance this term", level: 2 })).toBeVisible();
    await expect(page.getByText(/of \d+ school days in/)).toBeVisible();
    await expect(page.getByRole("list", { name: /last \d+ school days/ })).toBeVisible();
  });
});
