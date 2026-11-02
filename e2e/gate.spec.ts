// Stage 6: the gate (PRD 6.5 and section 18 acceptance), on a 360px Android phone.
import { expect, test, type Page } from "@playwright/test";
import { at, fetchInPage, person, schoolHost, signInAtSchool } from "./helpers";

const NORTH = schoolHost("north");

type GateStudent = { id: string; name: string; token: string };
const gate = () =>
  JSON.parse(process.env.E2E_GATE!) as {
    students: Record<"inout" | "blocked" | "manual" | "camera" | "mistake" | "lanes" | "early", GateStudent>;
    otherSchoolToken: string;
  };

/** A handheld scanner types the code and presses Enter. */
async function scan(page: Page, code: string) {
  await page.keyboard.type(code, { delay: 5 });
  await page.keyboard.press("Enter");
}

const result = (page: Page) => page.locator("#gate-result");
/** The repeat-scan window for the test school is 5 seconds. */
const waitOutRepeatWindow = (page: Page) => page.waitForTimeout(5500);

test.describe("the gate", () => {
  test("a gate officer lands on the gate, and a card checks in, is ignored when repeated, checks out and comes back in", async ({ page }) => {
    const s = gate().students.inout;
    await signInAtSchool(page, person("north", "gate"));
    await expect(page).toHaveURL(at(NORTH, "/gate"));
    await expect(page.getByText("Ready to scan")).toBeVisible();

    await scan(page, s.token);
    await expect(result(page).getByText("Checked in", { exact: true })).toBeVisible();
    await expect(result(page).getByText(s.name)).toBeVisible();
    await expect(result(page).getByText("JSS 2A")).toBeVisible();
    // The test school's late time is 00:01, so every arrival is late (FR-5.4).
    await expect(result(page).getByText("Late", { exact: true })).toBeVisible();
    await expect(page.getByRole("region", { name: "Last 10 scans" }).getByText(s.name)).toBeVisible();

    // The same card again straight away is ignored with a message (FR-5.6).
    await scan(page, s.token);
    await expect(result(page).getByText("Already scanned")).toBeVisible();
    await page.getByRole("button", { name: "Next student" }).click();

    await waitOutRepeatWindow(page);
    await scan(page, s.token);
    await expect(result(page).getByText("Checked out", { exact: true })).toBeVisible();
    // Closing time is 23:59 and nobody cleared this student, so the officer is told.
    await expect(result(page).getByText("Leaving before closing time. The office hasn't cleared this.")).toBeVisible();
    await page.getByRole("button", { name: "Next student" }).click();

    // A scan after leaving asks first (section 8).
    await waitOutRepeatWindow(page);
    await scan(page, s.token);
    await expect(result(page).getByText("Already left: coming back in?")).toBeVisible();
    await page.getByRole("button", { name: "Yes, let them in" }).click();
    await expect(result(page).getByText("Checked in", { exact: true })).toBeVisible();
    await expect(result(page).getByText("Back in")).toBeVisible();
  });

  test("unknown, other-school and blocked cards are refused in plain words", async ({ page }) => {
    const g = gate();
    await signInAtSchool(page, person("north", "gate"));
    await scan(page, "ZZZZZZZZZZZZZZZZZZZZZZZZ");
    await expect(result(page).getByText("Card not recognised")).toBeVisible();
    await page.getByRole("button", { name: "Next student" }).click();

    // Another school's real card looks exactly like a made-up one (DECISIONS item 6).
    await scan(page, g.otherSchoolToken);
    await expect(result(page).getByText("Card not recognised")).toBeVisible();
    await expect(result(page)).not.toContainText("South");
    await page.getByRole("button", { name: "Next student" }).click();

    await scan(page, g.students.blocked.token);
    await expect(result(page).getByText("Card disabled")).toBeVisible();
    await expect(result(page).getByText(g.students.blocked.name)).toBeVisible();
  });

  test("a manual check-in needs a reason and goes in the audit log with the officer's name", async ({ page }) => {
    const s = gate().students.manual;
    await signInAtSchool(page, person("north", "gate"));
    await page.getByRole("button", { name: "Search" }).click();
    const sheet = page.getByRole("dialog");
    await sheet.getByLabel("Name or admission number").fill(s.name);
    await sheet.getByRole("button", { name: new RegExp(s.name) }).click();
    await sheet.getByRole("button", { name: "Check in by hand" }).click();
    await expect(sheet.getByText("Choose why this is a manual entry.")).toBeVisible();
    await sheet.getByRole("radio", { name: "Forgot card" }).check();
    await sheet.getByRole("button", { name: "Check in by hand" }).click();
    await expect(result(page).getByText("Checked in", { exact: true })).toBeVisible();
    await expect(result(page).getByText("Manual", { exact: true })).toBeVisible();

    await page.context().clearCookies();
    await signInAtSchool(page, person("north", "admin"));
    await page.goto(at(NORTH, "/audit"));
    await expect(page.getByText(`Gift Gate checked in ${s.name} by hand (forgot card)`)).toBeVisible();
  });

  test("teachers can't open the gate, and only admins can print a day pass", async ({ page }) => {
    const s = gate().students.early;
    await signInAtSchool(page, person("north", "teacher"));
    await page.goto(at(NORTH, "/gate"));
    await expect(page).toHaveURL(at(NORTH, "/home"));
    const refused = await fetchInPage(page, `/cards/day-pass?student=${s.id}`);
    expect(refused.status).toBe(403);

    await page.context().clearCookies();
    await signInAtSchool(page, person("north", "admin"));
    const pass = await fetchInPage(page, `/cards/day-pass?student=${s.id}`);
    expect(pass.type).toBe("application/pdf");
    expect(pass.cache).toContain("no-store");
  });

  test("without internet the gate says so and saves nothing", async ({ page, context }) => {
    await signInAtSchool(page, person("north", "gate"));
    await context.setOffline(true);
    await expect(page.getByRole("alert").filter({ hasText: "No internet" }).first()).toBeVisible();
    await scan(page, gate().students.lanes.token);
    await expect(result(page).getByText("No internet")).toBeVisible();
    await expect(result(page).getByText("Nothing has been recorded.")).toBeVisible();
    await context.setOffline(false);
  });

  test("two lanes scanning the same student at the same moment record them once", async ({ page, context }) => {
    const s = gate().students.lanes;
    await signInAtSchool(page, person("north", "gate"));
    const lane2 = await context.newPage();
    await lane2.goto(at(NORTH, "/gate"));
    await expect(lane2.locator("html[data-gate-ready]")).toBeAttached();
    await Promise.all([scan(page, s.token), scan(lane2, s.token)]);
    const answers = await Promise.all(
      [page, lane2].map(async (p) => {
        await expect(result(p).getByText(/Checked in|Already scanned/).first()).toBeVisible();
        return (await result(p).innerText()).includes("Already scanned") ? "duplicate" : "in";
      }),
    );
    expect(answers.sort()).toEqual(["duplicate", "in"]);
  });

  test("the office clears an early leaver, sees today's entries and cancels a wrong one", async ({ page }) => {
    const { early, mistake } = gate().students;
    await signInAtSchool(page, person("north", "admin"));

    // Early dismissal (FR-5.11), from the student's record.
    await page.goto(at(NORTH, `/students/${early.id}`));
    await page.getByRole("button", { name: "Clear to leave early" }).click();
    await page.getByRole("dialog").getByLabel("Reason").fill("Dentist at 2 pm");
    await page.getByRole("dialog").getByRole("button", { name: "Clear to leave today" }).click();
    await expect(page.getByText("Cleared to leave early today. The gate will show it at check-out.")).toBeVisible();

    // Admins can use the gate too.
    await page.goto(at(NORTH, "/gate"));
    await expect(page.locator("html[data-gate-ready]")).toBeAttached();
    await scan(page, early.token);
    await expect(result(page).getByText("Checked in", { exact: true })).toBeVisible();
    await waitOutRepeatWindow(page);
    await scan(page, early.token);
    await expect(result(page).getByText("Cleared to leave early: Dentist at 2 pm")).toBeVisible();

    await scan(page, mistake.token);
    await expect(result(page).getByText(mistake.name)).toBeVisible();

    // The scan was a mistake: cancel it from Today at the gate (FR-5.13).
    await page.goto(at(NORTH, "/today?tab=entries"));
    const row = page.getByRole("listitem").filter({ hasText: mistake.name });
    await row.getByRole("button", { name: "Fix" }).click();
    await page.getByRole("dialog").getByLabel("Why is this entry wrong?").fill("Scanned by mistake");
    await page.getByRole("dialog").getByRole("button", { name: "Cancel this entry" }).click();
    await expect(page.getByText("Entry cancelled. It's kept, crossed out, with your reason.")).toBeVisible();
    await expect(page.getByRole("listitem").filter({ hasText: mistake.name }).getByText(/Cancelled by Ade Admin: Scanned by mistake/)).toBeVisible();

    await page.goto(at(NORTH, "/audit"));
    await expect(page.getByText(`Ade Admin cancelled a wrong gate entry for ${mistake.name} (Scanned by mistake)`)).toBeVisible();
    await expect(page.getByText(`Ade Admin cleared ${early.name} to leave early today (Dentist at 2 pm)`)).toBeVisible();
  });
});
