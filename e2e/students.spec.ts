// Stage 4: students, parents, classes and spreadsheet import.
import { expect, test, type Page } from "@playwright/test";
import { at, person, schoolHost, signInAtSchool, testParent } from "./helpers";

const NORTH = schoolHost("north");
const unique = () => Date.now().toString(36).toUpperCase() + Math.floor(Math.random() * 1000);
const digits = (n: number) => String(Math.floor(Math.random() * 10 ** n)).padStart(n, "1");
/** A made-up Nigerian mobile number, different every run. */
const randomPhone = () => `0803 ${digits(3)} ${digits(4)}`;

async function asAdmin(page: Page, path: string) {
  await signInAtSchool(page, person("north", "admin"));
  await page.goto(at(NORTH, path));
}

/** Searches the way a person does: type, then press Enter (leavers included when asked). */
async function search(page: Page, text: string, includeLeavers = false) {
  await page.goto(at(NORTH, includeLeavers ? "/students?status=all" : "/students"));
  const box = page.getByRole("searchbox", { name: "Find a student" });
  await box.fill(text);
  await box.press("Enter");
  await expect(page).toHaveURL(/q=/);
}

test.describe("student records", () => {
  test("an admin adds a student and a parent, then finds them by name, number and phone", async ({ page }) => {
    test.slow();
    const id = unique();
    const name = `Kunle Test ${id}`;
    const admission = `T/${id}`;
    const phone = randomPhone();

    await asAdmin(page, "/students/new");
    await page.getByLabel("Full name").fill(name);
    await page.getByLabel("Admission number").fill(admission);
    await page.getByLabel("Class").selectOption({ label: "JSS 1A" });
    await page.getByText("Male", { exact: true }).click();
    await page.getByRole("button", { name: "Add student" }).click();
    await expect(page.getByText("Student added. Now add their parent.")).toBeVisible();
    await expect(page.getByRole("heading", { name, level: 1 })).toBeVisible();

    // The "Add a parent" sheet opens by itself for a new student.
    const sheet = page.getByRole("dialog");
    await expect(sheet).toBeVisible();
    await sheet.getByRole("textbox", { name: /^Phone number/ }).fill(phone);
    await sheet.getByRole("textbox", { name: "Full name", exact: true }).fill(`Parent of ${id}`);
    await sheet.getByRole("combobox", { name: /^Relationship/ }).fill("Father");
    await sheet.getByRole("button", { name: "Add parent" }).click();
    await expect(page.getByText("Parent added.")).toBeVisible();
    await expect(page.getByText("Father · main contact")).toBeVisible();

    for (const q of [name.split(" ").slice(-1)[0], admission, phone]) {
      await search(page, q);
      await expect(page.getByRole("link", { name: new RegExp(name) })).toBeVisible();
    }
  });

  test("a student who leaves is kept, but no longer listed as at school", async ({ page }) => {
    test.slow();
    await asAdmin(page, "/students");
    await search(page, "Setup Chidi North");
    await page.getByRole("link", { name: /Setup Chidi North/ }).click();
    await page.getByRole("radio", { name: "Withdrawn" }).check();
    await page.getByRole("button", { name: "Save status" }).click();
    await expect(page.getByText("Status saved.")).toBeVisible();

    await search(page, "Setup Chidi North");
    await expect(page.getByText(/No students match/)).toBeVisible();
    await search(page, "Setup Chidi North", true);
    await expect(page.getByRole("link", { name: /Setup Chidi North/ })).toContainText("Withdrawn");
  });

  test("opening a student's record is written in the audit log", async ({ page }) => {
    await asAdmin(page, "/students");
    await search(page, "Setup Tolu North");
    await page.getByRole("link", { name: /Setup Tolu North/ }).click();
    await expect(page.getByRole("heading", { name: "Setup Tolu North", level: 1 })).toBeVisible();
    await page.goto(at(NORTH, "/audit"));
    await expect(page.getByText("Ade Admin viewed Setup Tolu North's record").first()).toBeVisible();
  });

  test("brothers and sisters share one parent record", async ({ page }) => {
    await asAdmin(page, "/students");
    await search(page, "0800 000 3001");
    await expect(page.getByRole("link", { name: /^Setup Tolu North/ })).toBeVisible();
    await expect(page.getByRole("link", { name: /^Setup Femi North/ })).toBeVisible();
    await page.getByRole("link", { name: /Setup Tolu North/ }).click();
    await page.getByRole("tab", { name: /^Parents/ }).click();
    await page.getByRole("link", { name: /^Setup Mother North/ }).click();
    await expect(page.getByRole("heading", { name: "Children at the school" })).toBeVisible();
    await expect(page.getByRole("link", { name: /^Setup Femi North/ })).toBeVisible();
    await expect(page.getByRole("link", { name: /^Setup Tolu North/ })).toBeVisible();
  });
});

test.describe("spreadsheet import", () => {
  const csv = (rows: string[][]) =>
    Buffer.from(
      [
        "Admission number,Full name,Class,Gender (F or M),Date of birth,Parent 1 name,Parent 1 relationship,Parent 1 phone",
        ...rows.map((r) => r.join(",")),
      ].join("\r\n"),
    );

  test("a file with mistakes saves nothing; once fixed, every row is imported", async ({ page }) => {
    test.slow();
    const id = unique();
    const mum = randomPhone();
    await asAdmin(page, "/students/import");
    const picker = page.locator("input[type=file]");
    await expect(picker).toBeEnabled();

    await picker.setInputFiles({
      name: "register.csv",
      mimeType: "text/csv",
      buffer: csv([
        [`I/${id}-1`, `Imported Ada ${id}`, "JSS 1A", "F", "02/03/2014", "Imported Mum", "mother", "0803 123"],
        [`I/${id}-2`, `Imported Obi ${id}`, "JSS 9Z", "M", "", "Imported Dad", "father", "0805 222 3333"],
      ]),
    });
    await expect(page.getByRole("heading", { name: "2 things to fix in register.csv" })).toBeVisible();
    await expect(page.getByText(/Row 2:.*isn't a Nigerian phone number/)).toBeVisible();
    await expect(page.getByText(/Row 3:.*Class "JSS 9Z" doesn't exist/)).toBeVisible();
    await expect(page.getByRole("link", { name: "Download the list of problems" })).toBeVisible();
    await search(page, `Imported Ada ${id}`);
    await expect(page.getByText(/No students match/)).toBeVisible();

    await page.goto(at(NORTH, "/students/import"));
    await expect(picker).toBeEnabled();
    await picker.setInputFiles({
      name: "register.csv",
      mimeType: "text/csv",
      buffer: csv([
        [`I/${id}-1`, `Imported Ada ${id}`, "JSS 1A", "F", "02/03/2014", "Imported Mum", "mother", mum],
        [`I/${id}-2`, `Imported Obi ${id}`, "JSS 2B", "M", "", "Imported Mum", "mother", mum],
      ]),
    });
    await expect(page.getByRole("heading", { name: "3. All 2 rows look right" })).toBeVisible();
    await page.getByRole("button", { name: "Import 2 students" }).click();
    await expect(page.getByText("2 students imported")).toBeVisible();
    await expect(page.getByText("1 new parent was added")).toBeVisible();

    await search(page, `${id}`);
    await expect(page.getByRole("link", { name: new RegExp(`Imported Ada ${id}`) })).toBeVisible();
    await expect(page.getByRole("link", { name: new RegExp(`Imported Obi ${id}`) })).toBeVisible();
  });
});

test.describe("who sees which students", () => {
  test("a teacher sees only the class they lead, and no student records", async ({ page }) => {
    await signInAtSchool(page, person("north", "teacher"));
    await page.getByRole("link", { name: "My class" }).first().click();
    await expect(page.getByRole("heading", { name: /JSS 1A/ })).toBeAttached();
    // Only the visible page counts (the home page stays loaded, hidden, after moving on).
    await expect(page.getByRole("main").getByText("Setup Tolu North")).toBeVisible();
    await expect(page.getByText("Setup Chidi North")).toHaveCount(0);
    await expect(page.getByText("Setup Femi North")).toHaveCount(0);
    await page.goto(at(NORTH, "/students"));
    await expect(page).toHaveURL(at(NORTH, "/home"));
  });

  test("a parent signs in with their phone and sees only their own children", async ({ page }) => {
    const parent = testParent();
    await signInAtSchool(page, parent);
    await expect(page.getByRole("heading", { name: "Your children" })).toBeVisible();
    await expect(page.getByText("Setup Tolu North")).toBeVisible();
    await expect(page.getByText("Setup Femi North")).toBeVisible();
    await expect(page.getByText("Setup Chidi North")).toHaveCount(0);
    await page.goto(at(NORTH, "/students"));
    await expect(page).toHaveURL(at(NORTH, "/home"));
  });

  test("the class teacher is chosen on the Classes page", async ({ page }) => {
    await asAdmin(page, "/classes");
    await expect(page.getByRole("heading", { name: "School year 2026/2027" })).toBeVisible();
    await expect(page.getByLabel("Class teacher for JSS 1A")).toHaveValue(/.+/);
    await expect(page.getByLabel("Class teacher for JSS 1A").locator("option:checked")).toHaveText("Tayo Teacher");
  });
});
