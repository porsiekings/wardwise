import { expect, test } from "@playwright/test";
import { at, CONSOLE, noSidewaysScroll, ROOT, signInAsOwner } from "./helpers";


test.describe("school web addresses", () => {
  test("Samdeb's address shows Samdeb in its green", async ({ page }) => {
    await page.goto(at(`samdeb.${ROOT}`));
    await expect(page.getByRole("banner").getByRole("link", { name: "Samdeb School" })).toBeVisible();
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expect(page.locator("main .btn-brand").first()).toHaveCSS("background-color", "rgb(6, 95, 70)");
    await noSidewaysScroll(page);
  });

  test("Echelon's address shows Echelon in its blue", async ({ page }) => {
    await page.goto(at(`echelon.${ROOT}`));
    await expect(page.getByRole("banner").getByRole("link", { name: "Echelon School" })).toBeVisible();
    await expect(page.locator("main .btn-brand").first()).toHaveCSS("background-color", "rgb(10, 61, 143)");
  });

  test("an unknown address shows School not found", async ({ page }) => {
    await page.goto(at(`nope.${ROOT}`));
    await expect(page.getByRole("heading", { name: "School not found" })).toBeVisible();
  });

  test("the console cannot be opened from a school's address or the main address", async ({ page }) => {
    // Internal folders and the console's own paths are "not found" everywhere but the console's address.
    for (const url of [
      at(ROOT, "/console/sign-in"),
      at(ROOT, "/s/samdeb"),
      at(`samdeb.${ROOT}`, "/console/sign-in"),
      at(`samdeb.${ROOT}`, "/schools/new"),
      at(`samdeb.${ROOT}`, "/log"),
    ]) {
      await page.goto(url);
      await expect(page.getByRole("heading", { name: /not found/ })).toBeVisible();
      await expect(page.getByLabel("Password")).toHaveCount(0);
    }
    // A school's /sign-in is that school's own staff sign-in, never the owner console's.
    await page.goto(at(`samdeb.${ROOT}`, "/sign-in"));
    await expect(page.getByText("Sign in to Samdeb on Wardwise.")).toBeVisible();
    await expect(page.getByText("For the Wardwise platform owner only.")).toHaveCount(0);
  });
});

test.describe("owner console", () => {
  test("asks for sign-in first", async ({ page }) => {
    await page.goto(at(CONSOLE));
    await expect(page).toHaveURL(at(CONSOLE, "/sign-in"));
    await expect(page.getByRole("heading", { name: "Sign in" })).toBeVisible();
    await noSidewaysScroll(page);
  });

  test("a wrong password gets a plain message", async ({ page }) => {
    await page.goto(at(CONSOLE, "/sign-in"));
    await page.getByLabel("Email").fill(process.env.E2E_OWNER_EMAIL!);
    await page.getByLabel("Password").fill("not-the-password");
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect(page.getByText("That email or password is wrong. Try again.")).toBeVisible();
  });

  test("the add form explains each problem before saving", async ({ page }) => {
    await signInAsOwner(page);
    await page.getByRole("link", { name: "Add a school" }).click();
    await page.getByLabel("Full name").fill("Bad School");
    await page.getByLabel("Short name").fill("Bad");
    await page.getByLabel("Web address").fill("console");
    await page.getByLabel("Brand colour").fill("#FFD700");
    await page.getByLabel("Tint colour").fill("#ECFDF5");
    await page.getByRole("button", { name: "Add school" }).click();
    await expect(page.getByText("That web address is reserved. Try another.")).toBeVisible();
    await expect(page.getByText("White text can't be read on this colour. Choose a darker colour.")).toBeVisible();
    await noSidewaysScroll(page);

    await page.getByLabel("Web address").fill("samdeb");
    await page.getByLabel("Brand colour").fill("#065F46");
    await page.getByRole("button", { name: "Add school" }).click();
    await expect(page.getByText("That web address is already taken. Try another.")).toBeVisible();
  });

  test("the owner adds a school, its page works, and disabling hides it", async ({ page }) => {
    test.slow(); // a long journey: seven pages and three saves
    const subdomain = `e2e-${Date.now().toString(36)}`;
    const name = `E2E Academy ${subdomain}`;

    await signInAsOwner(page);
    await expect(page.getByText("Samdeb School")).toBeVisible();
    await noSidewaysScroll(page);

    await page.getByRole("link", { name: "Add a school" }).click();
    await page.getByLabel("Full name").fill(name);
    await page.getByLabel("Short name").fill("E2E");
    await page.getByLabel("Web address").fill(subdomain);
    await page.getByLabel("Brand colour").fill("#0a3d8f");
    await page.getByLabel("Tint colour").fill("#eaf1fc");
    await page.getByRole("button", { name: "Add school" }).click();
    await expect(page.getByRole("status")).toHaveText("School added.");

    await page.goto(at(`${subdomain}.${ROOT}`));
    await expect(page.getByRole("heading", { name: "Welcome to E2E" })).toBeVisible();

    await page.goBack();
    await page.getByRole("button", { name: "Disable school" }).click();
    await expect(page.getByRole("status")).toHaveText("School disabled. Its pages are now hidden.");
    await page.goto(at(`${subdomain}.${ROOT}`));
    await expect(page.getByRole("heading", { name: "School not found" })).toBeVisible();

    await page.goto(at(CONSOLE, "/log"));
    await expect(page.getByText(`Added a school: ${name}`)).toBeVisible();
    await expect(page.getByText(`Disabled a school: ${name}`)).toBeVisible();
  });
});
