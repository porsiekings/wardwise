// Stage 2: signing in, the roles, managing people, the audit log, and keeping schools apart.
import { expect, test, type Page } from "@playwright/test";
import { at, CONSOLE, enterTwoStepCode, person, schoolHost, signInAsOwner, signInAtSchool } from "./helpers";
import { totp } from "./totp";

const WRONG = "That email, phone number or password is wrong. Try again.";
const unique = () => Date.now().toString(36) + Math.floor(Math.random() * 1000);

/** A made-up 300px "photo" (soft colours, no real person: CLAUDE.md rule 6). */
async function testPhoto() {
  const sharp = (await import("sharp")).default;
  return sharp({ create: { width: 300, height: 300, channels: 3, background: { r: 40, g: 120, b: 90 } } }).png().toBuffer();
}

/** Adds a teacher as the given admin and returns the temporary password shown. */
async function addTeacher(page: Page, name: string, login: string) {
  await page.goto(at(schoolHost("north"), "/people/new"));
  await page.getByLabel("Full name").fill(name);
  await page.getByLabel("Email or phone number").fill(login);
  await page.getByLabel("Teacher").check();
  await page.getByRole("button", { name: "Add person" }).click();
  const box = page.getByRole("status").filter({ hasText: "Temporary password" });
  await expect(box).toBeVisible();
  return (await box.locator(".font-mono").textContent())!.trim();
}

test.describe("signing in", () => {
  test("the sign-in page wears the school's colours; a wrong password gets one plain message", async ({ page }) => {
    await page.goto(at(schoolHost("north"), "/sign-in"));
    // The school's colour fills the header; the main button is Wardwise gold (look D, 25 November 2026).
    const brand = await page.locator(".app-shell").evaluate((e) => getComputedStyle(e).getPropertyValue("--color-brand").trim().toLowerCase());
    expect(brand).toBe("#065f46");
    await expect(page.getByRole("button", { name: "Sign in" })).toHaveCSS("background-color", "rgb(245, 183, 0)");
    await expect(page.getByText("Sign in to North on Wardwise.")).toBeVisible();
    await page.getByLabel("Email or phone number").fill(person("north", "teacher").login);
    await page.getByLabel("Password").fill("wrong-password-1");
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect(page.getByText(WRONG)).toBeVisible();
  });

  test("a teacher signs in and sees the teacher's home, without the admin tools", async ({ page }) => {
    await signInAtSchool(page, person("north", "teacher"));
    await expect(page.getByRole("heading", { level: 1 })).toContainText("Tayo");
    await expect(page.getByRole("link", { name: "People" })).toHaveCount(0);
    await page.goto(at(schoolHost("north"), "/people"));
    await expect(page).toHaveURL(at(schoolHost("north"), "/home"));
  });

  test("a gate officer signs in with a phone number, written the everyday way", async ({ page }) => {
    await signInAtSchool(page, person("north", "gate"), "0800 000 0101");
    // Gate officers go straight to scanning (FR-5.1).
    await expect(page).toHaveURL(/\/gate$/);
    await expect(page.getByText("Ready to scan")).toBeVisible();
  });

  test("someone from another school gets the same message as a wrong password", async ({ page }) => {
    const southTeacher = person("south", "teacher");
    await page.goto(at(schoolHost("north"), "/sign-in"));
    await page.getByLabel("Email or phone number").fill(southTeacher.login);
    await page.getByLabel("Password").fill(southTeacher.password);
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect(page.getByText(WRONG)).toBeVisible();
    await page.goto(at(schoolHost("north"), "/home"));
    await expect(page).toHaveURL(at(schoolHost("north"), "/sign-in"));
  });

  test("a sign-in at one school does not work at another school or the console", async ({ page }) => {
    await signInAtSchool(page, person("north", "admin"));
    await page.goto(at(schoolHost("south"), "/home"));
    await expect(page).toHaveURL(at(schoolHost("south"), "/sign-in"));
    await page.goto(at(CONSOLE, "/"));
    await expect(page).toHaveURL(at(CONSOLE, "/sign-in"));
  });
});

test.describe("managing people", () => {
  test("an admin adds a teacher, who must choose a new password, and it is all in the audit log", async ({ page, browser }) => {
    test.slow();
    const name = `New Teacher ${unique()}`;
    const login = `new-${unique()}@e2e-north.wardwise.test`;
    await signInAtSchool(page, person("north", "admin"));
    const temporary = await addTeacher(page, name, login);

    const theirs = await browser.newPage();
    await theirs.goto(at(schoolHost("north"), "/sign-in"));
    await theirs.getByLabel("Email or phone number").fill(login);
    await theirs.getByLabel("Password").fill(temporary);
    await theirs.getByRole("button", { name: "Sign in" }).click();
    await expect(theirs.getByRole("heading", { name: "Choose your password" })).toBeVisible();
    await theirs.goto(at(schoolHost("north"), "/home"));
    await expect(theirs).toHaveURL(at(schoolHost("north"), "/change-password"));
    await theirs.getByLabel("New password").fill("short");
    await theirs.getByLabel("Type it again").fill("short");
    await theirs.getByRole("button", { name: "Save password" }).click();
    await expect(theirs.getByText("Use at least 10 characters.")).toBeVisible();
    await theirs.getByLabel("New password").fill("lagosclass2026");
    await theirs.getByLabel("Type it again").fill("lagosclass2026");
    await theirs.getByRole("button", { name: "Save password" }).click();
    // Stage 10c-3: staff go on to add their photo, and can skip.
    await expect(theirs.getByRole("heading", { name: "Add your photo" })).toBeVisible();
    await expect(theirs.getByText("Only the proprietor and admins at")).toBeVisible();
    await theirs.getByRole("link", { name: "Skip for now" }).click();
    await expect(theirs.getByRole("heading", { level: 1 })).toContainText(name.split(" ")[0]);
    // The home page reminds them, and the photo is saved from there.
    await theirs.getByRole("link", { name: /Add your photo/ }).click();
    await theirs.locator('input[type="file"]:not([capture])').setInputFiles({ name: "me.png", mimeType: "image/png", buffer: await testPhoto() });
    await expect(theirs.getByRole("img", { name: "Your new photo" })).toBeVisible();
    await theirs.getByRole("button", { name: "Save photo" }).click();
    await expect(theirs.getByText("Your photo is saved.")).toBeVisible();
    await expect(theirs.getByRole("link", { name: /Add your photo/ })).toHaveCount(0);
    await theirs.close();

    // The admin sees the photo in People.
    await page.goto(at(schoolHost("north"), "/people"));
    await expect(page.getByRole("link", { name: new RegExp(name) }).locator("img")).toBeVisible();

    await page.goto(at(schoolHost("north"), "/audit"));
    await expect(page.getByText(`Ade Admin added ${name} as Teacher`)).toBeVisible();
    await expect(page.getByText(`${name} chose a new password`)).toBeVisible();
    await expect(page.getByText(`${name} added their photo`)).toBeVisible();
  });

  test("switching an account off works at once", async ({ page, browser }) => {
    test.slow();
    const name = `Leaving Teacher ${unique()}`;
    const login = `leaving-${unique()}@e2e-north.wardwise.test`;
    await signInAtSchool(page, person("north", "admin"));
    const temporary = await addTeacher(page, name, login);

    // They sign in and set their password.
    const theirs = await browser.newPage();
    await theirs.goto(at(schoolHost("north"), "/sign-in"));
    await theirs.getByLabel("Email or phone number").fill(login);
    await theirs.getByLabel("Password").fill(temporary);
    await theirs.getByRole("button", { name: "Sign in" }).click();
    await theirs.getByLabel("New password").fill("leavingsoon2026");
    await theirs.getByLabel("Type it again").fill("leavingsoon2026");
    await theirs.getByRole("button", { name: "Save password" }).click();
    await expect(theirs.getByRole("heading", { name: "Add your photo" })).toBeVisible();
    await theirs.getByRole("link", { name: "Skip for now" }).click();
    await expect(theirs).toHaveURL(at(schoolHost("north"), "/home"));
    // The first home page after sign-in loads slowly on the throttled phone profile.
    await expect(theirs.getByRole("heading", { level: 1 })).toContainText(name.split(" ")[0], { timeout: 20_000 });

    // The admin switches them off.
    await page.getByRole("link", { name: "See their account" }).click();
    await page.getByRole("button", { name: "Switch account off" }).click();
    await expect(page.getByText("Their account is switched off.")).toBeVisible();

    // Their very next page load signs them out, and they can't sign back in.
    await theirs.reload();
    await expect(theirs).toHaveURL(at(schoolHost("north"), "/sign-in"));
    await theirs.getByLabel("Email or phone number").fill(login);
    await theirs.getByLabel("Password").fill("leavingsoon2026");
    await theirs.getByRole("button", { name: "Sign in" }).click();
    await expect(theirs.getByText("This account has been switched off. Ask your school admin.")).toBeVisible();
    await theirs.close();

    await page.goto(at(schoolHost("north"), "/audit"));
    await expect(page.getByText(`Ade Admin switched off ${name}'s account`)).toBeVisible();
  });

  test("a school admin can't change the proprietor's account", async ({ page }) => {
    await signInAtSchool(page, person("north", "admin"));
    // On phones People sits in the More menu, so go there directly.
    await page.goto(at(schoolHost("north"), "/people"));
    await expect(page.getByRole("link", { name: /Nora Proprietor/ })).toHaveCount(0);
    await expect(page.getByText("Nora Proprietor")).toBeVisible();
  });
});

test("forgotten password: the email link lets them choose a new one", async ({ page }) => {
  test.slow();
  const who = person("south", "proprietor");
  const mailpit = "http://127.0.0.1:54324/api/v1";
  const since = Date.now();

  await page.goto(at(schoolHost("south"), "/forgot-password"));
  await page.getByLabel("Email or phone number").fill(who.login);
  await page.getByRole("button", { name: "Send me a link or code" }).click();
  await expect(page.getByText(`If ${who.login} has an account at this school`)).toBeVisible();

  // Read the email from the local test mailbox (nothing real is sent).
  let link = "";
  await expect(async () => {
    const found = await (await fetch(`${mailpit}/search?query=${encodeURIComponent(`to:${who.login}`)}`)).json();
    const latest = found.messages?.find((m: { Created: string }) => new Date(m.Created).getTime() >= since - 5000);
    expect(latest).toBeTruthy();
    const message = await (await fetch(`${mailpit}/message/${latest.ID}`)).json();
    link = (message.Text.match(/https?:\/\/\S+/) ?? [""])[0].replace(/[)\]>]+$/, "");
    expect(link).toContain("/auth/v1/verify");
  }).toPass({ timeout: 30_000 });

  await page.goto(link);
  // A proprietor passes two-step first (Stage 10), then chooses the new password.
  await expect(page.getByRole("heading", { name: "Enter your code" })).toBeVisible();
  await expect(page).toHaveURL(/next=password/);
  await enterTwoStepCode(page, who.totp!);
  await expect(page.getByRole("heading", { name: "Choose your password" })).toBeVisible();
  await page.getByLabel("New password").fill("southreset2026");
  await page.getByLabel("Type it again").fill("southreset2026");
  await page.getByRole("button", { name: "Save password" }).click();
  await expect(page.getByText("Your new password is saved.")).toBeVisible();
});

test("the platform owner sets a new school's proprietor, who signs in at the school", async ({ page, browser }) => {
  test.slow();
  const sub = `e2e-${unique()}`;
  const login = `proprietor-${unique()}@wardwise.test`;

  await signInAsOwner(page);
  await page.getByRole("link", { name: "Add a school" }).click();
  await page.getByLabel("Full name").fill(`Owner Test ${sub}`);
  await page.getByLabel("Short name").fill("OwnerTest");
  await page.getByLabel("Web address").fill(sub);
  await page.getByLabel("Brand colour").fill("#065F46");
  await page.getByLabel("Tint colour").fill("#ECFDF5");
  await page.getByRole("button", { name: "Add school" }).click();
  await expect(page.getByRole("status").filter({ hasText: "School added." })).toBeVisible();
  await expect(page.getByText("has no proprietor yet")).toBeVisible();

  const section = page.locator("section").filter({ hasText: "Set the proprietor" });
  await section.getByLabel("Full name").fill("Pat Owner-Made");
  await section.getByLabel("Email or phone number").fill(login);
  await section.getByRole("button", { name: "Set proprietor" }).click();
  const box = page.getByRole("status").filter({ hasText: "Temporary password" });
  await expect(box).toBeVisible();
  const temporary = (await box.locator(".font-mono").textContent())!.trim();

  const theirs = await browser.newPage();
  await theirs.goto(at(`${sub}.localhost`, "/sign-in"));
  await theirs.getByLabel("Email or phone number").fill(login);
  await theirs.getByLabel("Password").fill(temporary);
  await theirs.getByRole("button", { name: "Sign in" }).click();
  // Stage 10: a new proprietor sets up two-step first, with an authenticator app.
  await expect(theirs.getByRole("heading", { name: "Set up two-step sign-in" })).toBeVisible();
  await theirs.getByRole("button", { name: "Show my QR code" }).click();
  await expect(theirs.getByRole("img", { name: "QR code for your authenticator app" })).toBeVisible();
  await theirs.getByText("Can't scan? Type a key instead").click();
  const secret = (await theirs.getByTestId("two-step-secret").textContent())!.trim();
  await theirs.getByLabel("6-digit code").fill(totp(secret));
  await theirs.getByRole("button", { name: "Turn on two-step" }).click();
  await expect(theirs.getByRole("list", { name: "Backup codes" }).getByRole("listitem")).toHaveCount(10);
  await theirs.getByRole("link", { name: "I've saved my codes" }).click();
  await theirs.getByLabel("New password").fill("proprietor2026");
  await theirs.getByLabel("Type it again").fill("proprietor2026");
  await theirs.getByRole("button", { name: "Save password" }).click();
  await theirs.getByRole("link", { name: "Skip for now" }).click();
  await expect(theirs.getByRole("heading", { level: 1 })).toContainText("Pat");
  await theirs.goto(at(`${sub}.localhost`, "/audit"));
  await expect(theirs.getByText("Wardwise platform owner made Pat Owner-Made the proprietor")).toBeVisible();
  await expect(theirs.getByText("by the Wardwise platform owner").first()).toBeVisible();
  await theirs.close();

  await page.goto(at(CONSOLE, "/log"));
  await expect(page.getByText(`Set a school's proprietor: Owner Test ${sub}`)).toBeVisible();
});
