// Stage 10: two-step verification for proprietors and school admins, on a 360px phone.
import { expect, test, type Page } from "@playwright/test";
import { at, enterTwoStepCode, person, schoolHost, signInAtSchool, type TestPerson } from "./helpers";
import { totp } from "./totp";

const NORTH = schoolHost("north");
const backupAdmin = () => JSON.parse(process.env.E2E_TWO_STEP!) as TestPerson & { id: string };

/** The password only, stopping at the two-step page. */
async function passwordOnly(page: Page, who: TestPerson) {
  await page.context().clearCookies();
  await page.goto(at(NORTH, "/sign-in"));
  await page.getByLabel("Email or phone number").fill(who.login);
  await page.getByLabel("Password").fill(who.password);
  await page.getByRole("button", { name: "Sign in" }).click();
}

test.describe("two-step sign-in", () => {
  test("a school admin's password alone opens nothing; the authenticator code does", async ({ page }) => {
    const ade = person("north", "admin");
    await passwordOnly(page, ade);
    await expect(page.getByRole("heading", { name: "Enter your code", level: 1 })).toBeVisible();
    // Every page sends them back until the code is in.
    await page.goto(at(NORTH, "/students"));
    await expect(page).toHaveURL(at(NORTH, "/two-step"));
    await page.getByLabel("6-digit code").fill("000000");
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect(page.getByText("That code didn't work.")).toBeVisible();
    await enterTwoStepCode(page, ade.totp!);
    await expect(page.getByRole("heading", { level: 1 })).toContainText("Ade");
    await page.goto(at(NORTH, "/students"));
    await expect(page.getByRole("heading", { name: "Students", level: 1 })).toBeVisible();
  });

  test("teachers and gate officers sign in with their password only", async ({ page }) => {
    await signInAtSchool(page, person("north", "teacher"));
    await expect(page).toHaveURL(at(NORTH, "/home"));
  });

  test("a lost phone: a backup code, a new authenticator, and the proprietor's reset, all logged", async ({ page }) => {
    test.slow();
    const bimpe = backupAdmin();
    // Backup codes from Settings, shown once.
    await signInAtSchool(page, bimpe);
    await page.goto(at(NORTH, "/settings"));
    await page.getByRole("button", { name: "Make new backup codes" }).click();
    const codes = page.getByRole("list", { name: "Backup codes" }).getByRole("listitem");
    await expect(codes).toHaveCount(10);
    const code = (await codes.first().textContent())!.trim();

    // The phone is lost: the password, then a backup code.
    await passwordOnly(page, bimpe);
    await page.getByText("Lost your phone?").click();
    await page.getByLabel("Backup code").fill(code);
    await page.getByRole("button", { name: "Use backup code" }).click();
    await expect(page.getByText("Your old phone can no longer sign you in.")).toBeVisible();

    // A new phone: set up again.
    await page.getByRole("button", { name: "Show my QR code" }).click();
    await page.getByText("Can't scan? Type a key instead").click();
    const secret = (await page.getByTestId("two-step-secret").textContent())!.trim();
    await page.getByLabel("6-digit code").fill(totp(secret));
    await page.getByRole("button", { name: "Turn on two-step" }).click();
    await page.getByRole("link", { name: "I've saved my codes" }).click();
    await expect(page.getByRole("heading", { level: 1 })).toContainText("Bimpe");

    // Lost again, with no codes: the proprietor resets it from People.
    await page.context().clearCookies();
    await signInAtSchool(page, person("north", "proprietor"));
    await page.goto(at(NORTH, `/people/${bimpe.id}`));
    await expect(page.getByText("Two-step sign-in").locator("..").getByText("On", { exact: true })).toBeVisible();
    await page.getByRole("button", { name: "Reset two-step" }).click();
    await expect(page.getByText("Their two-step sign-in is reset.")).toBeVisible();
    await expect(page.getByText("Not set up yet")).toBeVisible();

    await page.goto(at(NORTH, "/audit"));
    await expect(page.getByText("Bimpe Backup used a backup code (lost phone)").first()).toBeVisible();
    await expect(page.getByText("Bimpe Backup set up two-step sign-in").first()).toBeVisible();
    await expect(page.getByText("Nora Proprietor reset Bimpe Backup's two-step sign-in").first()).toBeVisible();
  });
});
