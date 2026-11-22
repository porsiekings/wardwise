// Stage 7: parent messages in practice mode (PRD 6.6), on a 360px Android phone.
import { expect, test, type Locator, type Page } from "@playwright/test";
import { at, person, schoolHost, signInAtSchool, type TestPerson } from "./helpers";

const NORTH = schoolHost("north");

type GateStudent = { id: string; name: string; token: string };
const students = () =>
  (JSON.parse(process.env.E2E_GATE!) as { students: Record<"message" | "fallback" | "absent", GateStudent> }).students;

/** Empties a box and types into it key by key, as a person does. */
async function type(box: Locator, text: string) {
  await box.click();
  await box.press("ControlOrMeta+a");
  await box.press("Delete");
  await box.pressSequentially(text, { delay: 5 });
}

async function scan(page: Page, code: string) {
  await page.keyboard.type(code, { delay: 5 });
  await page.keyboard.press("Enter");
}

/** One message in the log: the row naming this student (every test student's first name is "Gate"). */
const row = (page: Page, studentName: string, hasText: string | RegExp) =>
  page.getByRole("listitem").filter({ hasText: studentName }).filter({ hasText });

/** Messages are sent just after the scan answers; reload until the page shows what we expect. */
async function eventually(page: Page, url: string, check: () => Promise<void>) {
  await expect(async () => {
    await page.goto(url);
    await check();
  }).toPass({ timeout: 45_000, intervals: [1000, 2000, 3000] });
}

test.describe("parent messages (practice mode)", () => {
  test("a scan sends the parent a message, which arrives on their practice phone", async ({ page }) => {
    const s = students().message;
    await signInAtSchool(page, person("north", "gate"));
    await scan(page, s.token);
    await expect(page.locator("#gate-result").getByText("Checked in", { exact: true })).toBeVisible();

    await page.context().clearCookies();
    await signInAtSchool(page, person("north", "admin"));
    const first = s.name.split(" ")[0];
    await eventually(page, at(NORTH, `/messages?q=${encodeURIComponent(s.name)}`), async () => {
      await expect(row(page, s.name, `North: ${first} arrived late at`).getByText("Delivered", { exact: true })).toBeVisible({ timeout: 2000 });
    });
    await expect(page.getByText("Practice mode.")).toBeVisible();
    await page.getByRole("tab", { name: /^Practice phones/ }).click();
    const phone = page.getByRole("region", { name: "Practice phone of Setup Mother North" });
    await expect(phone.getByText(`North: ${first} arrived late at`).first()).toBeVisible();
    await expect(phone.getByText("Practice: not really sent")).toBeVisible();

    // The student's record lists it too, so the office can answer "I got no message".
    await page.goto(at(NORTH, `/students/${s.id}?tab=parents`));
    await expect(page.getByRole("heading", { name: "Messages to parents" })).toBeVisible();
    await expect(page.getByText(`North: ${first} arrived late at`).first()).toBeVisible();
  });

  test("when WhatsApp keeps failing, Wardwise tries 3 times and then sends an SMS instead", async ({ page }) => {
    const s = students().fallback;
    await signInAtSchool(page, person("north", "gate"));
    await scan(page, s.token);
    await expect(page.locator("#gate-result").getByText("Checked in", { exact: true })).toBeVisible();

    await page.context().clearCookies();
    await signInAtSchool(page, person("north", "admin"));
    await eventually(page, at(NORTH, `/messages?q=${encodeURIComponent(s.name)}`), async () => {
      await expect(row(page, s.name, "SMS instead of WhatsApp").getByText("Delivered", { exact: true })).toBeVisible({ timeout: 2000 });
    });
    const whatsapp = row(page, s.name, /WhatsApp · .* · 3 tries/);
    await expect(whatsapp.getByText("Failed", { exact: true })).toBeVisible();
    await expect(whatsapp.getByText("Practice WhatsApp failure (test number).")).toBeVisible();
  });

  test("the office sends absence alerts once a day to parents of students not in yet", async ({ page }) => {
    const s = students().absent;
    await signInAtSchool(page, person("north", "admin"));
    await page.goto(at(NORTH, "/today"));
    // No school on Saturdays and Sundays (Lagos time), so no alerts are due: the button stays
    // away. The sending itself is also proved by the database tests (09_messages) on any day.
    const lagosDay = new Date(new Date().toLocaleString("en-US", { timeZone: "Africa/Lagos" })).getDay();
    if (lagosDay === 0 || lagosDay === 6) {
      await expect(page.getByText("Nobody is waiting for an absence alert.", { exact: false })).toBeVisible();
      await expect(page.getByRole("button", { name: /^Send absence alerts/ })).toHaveCount(0);
      return;
    }
    await page.getByRole("button", { name: /^Send absence alerts \(\d+\)$/ }).click();
    await expect(page.getByText(/^Absence alerts sent for \d+ students?\.$/)).toBeVisible();
    // Everyone not in has had one now, so there's nothing more to send today.
    await expect(page.getByRole("button", { name: /^Send absence alerts/ })).toHaveCount(0);
    await expect(page.getByText("Nobody is waiting for an absence alert.", { exact: false })).toBeVisible();

    await eventually(page, at(NORTH, `/messages?q=${encodeURIComponent(s.name)}`), async () => {
      await expect(row(page, s.name, "has not arrived at school today. Please contact the school.")).toBeVisible({ timeout: 2000 });
    });
    await page.goto(at(NORTH, "/audit"));
    await expect(page.getByText(/Ade Admin sent absence alerts for \d+ students?/).first()).toBeVisible();
  });

  test("the office changes a parent's message choices and the school's wording", async ({ page }) => {
    await signInAtSchool(page, person("north", "admin"));

    // A parent's choices (FR-6.6): absence alerts can't be switched off.
    await page.goto(at(NORTH, "/students?q=Setup+Chidi+North"));
    await page.getByRole("link", { name: /Setup Chidi North/ }).click();
    await page.getByRole("tab", { name: /^Parents/ }).click();
    await page.getByRole("link", { name: /^Setup Father Other/ }).click();
    await expect(page.getByText("No messages go to this parent until their consent is recorded.")).toBeVisible();
    await page.getByRole("checkbox", { name: "When their child leaves" }).uncheck();
    await page.getByRole("button", { name: "Save message choices" }).click();
    await expect(page.getByText("Message choices saved.")).toBeVisible();
    await expect(page.getByRole("checkbox", { name: "When their child leaves" })).not.toBeChecked();
    await page.getByRole("checkbox", { name: "When their child leaves" }).check();
    await page.getByRole("button", { name: "Save message choices" }).click();
    await expect(page.getByText("Message choices saved.")).toBeVisible();

    // The school's own wording (FR-6.7), with a live preview; then back to Wardwise's.
    await page.goto(at(NORTH, "/settings/messages"));
    const late = page.getByRole("region", { name: "Arrived late" });
    const box = late.getByRole("textbox", { name: /^Wording/ });
    await type(box, "Your child has gone in.");
    // The live preview shows the new words once the page is ready to save them.
    await expect(late.getByText("Your child has gone in.", { exact: true })).toBeVisible();
    await late.getByRole("button", { name: "Save wording" }).click();
    await expect(late.getByText("Keep {first_name} in the message, so parents know which child it is about.")).toBeVisible();
    await type(box, "{school}: {first_name} came in late at {time}.");
    await expect(late.getByText("North: Ada came in late at 7:52 am.")).toBeVisible();
    await expect(late.getByText(/fits in one SMS/)).toBeVisible();
    await late.getByRole("button", { name: "Save wording" }).click();
    await expect(page.getByText("Wording saved. New messages use it straight away.")).toBeVisible();
    await page.getByRole("region", { name: "Arrived late" }).getByRole("button", { name: "Use Wardwise's wording" }).click();
    await expect(page.getByText("Back to Wardwise's wording.")).toBeVisible();
    await expect(page.getByRole("region", { name: "Arrived late" }).getByLabel("Wording")).toHaveValue(
      "{school}: {first_name} arrived late at {time}.",
    );
  });

  test("someone who signs in with a phone number resets their password with a code by SMS", async ({ page }) => {
    const who = JSON.parse(process.env.E2E_RESET!) as TestPerson;
    const newPassword = `New${Date.now().toString(36)}pass9`;
    await page.goto(at(NORTH, "/forgot-password"));
    await page.getByLabel("Email or phone number").fill(who.login);
    await page.getByRole("button", { name: "Send me a link or code" }).click();
    await expect(page.getByText(/we've sent it a 6-digit code by text message/)).toBeVisible();
    const code = (await page.locator("p", { hasText: "Practice mode: no real text is sent." }).locator("b.font-mono").innerText()).trim();
    expect(code).toMatch(/^\d{6}$/);

    // A wrong code is refused.
    await page.getByLabel("Code from the text message").fill(code === "000000" ? "111111" : "000000");
    await page.getByRole("textbox", { name: /^New password At least/ }).fill(newPassword);
    await page.getByLabel("New password again").fill(newPassword);
    await page.getByRole("button", { name: "Save my new password" }).click();
    await expect(page.getByText("That code is wrong or has expired. Check it, or ask for a new one.")).toBeVisible();

    await page.getByLabel("Code from the text message").fill(code);
    await page.getByRole("textbox", { name: /^New password At least/ }).fill(newPassword);
    await page.getByLabel("New password again").fill(newPassword);
    await page.getByRole("button", { name: "Save my new password" }).click();
    await expect(page.getByText("Your new password is saved. Sign in with it now.")).toBeVisible();
    await signInAtSchool(page, { ...who, password: newPassword });
  });
});
