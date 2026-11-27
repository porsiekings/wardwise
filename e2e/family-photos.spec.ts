// Step 9: photos by parents at 360px. The parent adds their own photo and a banner, then sends
// Tolu's photo with consent; the school approves it; a second one is turned down with a reason the
// parent sees. Pictures are plain coloured squares made here: never real people.
import { expect, test, type Page } from "@playwright/test";
import sharp from "sharp";
import { at, person, schoolHost, signInAtSchool, testParent } from "./helpers";

const NORTH = schoolHost("north");
const TOLU = "Setup Tolu North";

async function picture(width: number, height: number, colour: string) {
  return { name: "picture.png", mimeType: "image/png", buffer: await sharp({ create: { width, height, channels: 3, background: colour } }).png().toBuffer() };
}

/** Chooses a picture, again if needed: the page may still be starting up the first time. */
async function choose(page: Page, label: string | RegExp, file: Awaited<ReturnType<typeof picture>>, saveButton: string) {
  await expect(async () => {
    await page.getByLabel(label).setInputFiles(file);
    await expect(page.getByRole("button", { name: saveButton })).toBeVisible({ timeout: 3000 });
  }).toPass({ timeout: 30_000 });
}

async function openToluPhoto(page: Page) {
  // Tolu's page straight from the test setup (on a laptop with old test data the parent may have
  // more children than one page lists).
  const { childId } = testParent() as unknown as { childId: string };
  await page.goto(at(NORTH, `/children/${childId}/photo`));
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(/(Add|Change) Setup's photo/);
}

test.describe.serial("photos by parents", () => {
  test("a parent adds their own photo and a banner", async ({ page }) => {
    await signInAtSchool(page, testParent());
    await page.goto(at(NORTH, "/my-profile"));
    await choose(page, "Choose from gallery", await picture(400, 400, "#3b82f6"), "Save photo");
    await page.getByRole("button", { name: "Save photo" }).click();
    await expect(page.getByRole("status").filter({ hasText: "Your photo is saved." })).toBeVisible();

    await choose(page, /Choose a banner picture|Change banner/, await picture(1600, 900, "#7c3aed"), "Save banner");
    await page.getByRole("button", { name: "Save banner" }).click();
    await expect(page.getByRole("status").filter({ hasText: "Your banner is saved." })).toBeVisible();
    await expect(page.getByRole("link", { name: "Change your photo and banner" })).toBeVisible();
  });

  test("a parent sends Tolu's photo, with consent", async ({ page }) => {
    await signInAtSchool(page, testParent());
    await openToluPhoto(page);
    // No photo can be chosen until the parent agrees.
    await expect(page.getByLabel("Choose from gallery")).toHaveCount(0);
    await page.getByLabel(/I agree the school may use this photo/).check();
    await choose(page, "Choose from gallery", await picture(500, 600, "#f59e0b"), "Save photo");
    await page.getByRole("button", { name: "Save photo" }).click();
    await expect(page.getByRole("status").filter({ hasText: "Photo sent." })).toBeVisible();
    await openToluPhoto(page);
    await expect(page.getByText("Waiting for the school to approve the photo you sent.")).toBeVisible();
  });

  test("the school approves it, and it's logged", async ({ page }) => {
    await signInAtSchool(page, person("north", "admin"));
    await page.goto(at(NORTH, "/students/photos"));
    const item = page.getByRole("listitem").filter({ hasText: TOLU });
    await expect(item.getByRole("img", { name: `New photo: ${TOLU}` })).toBeVisible();
    await item.getByRole("button", { name: "Approve" }).click();
    await expect(page.getByRole("status").filter({ hasText: "Approved." })).toBeVisible();
    await page.goto(at(NORTH, "/audit"));
    await expect(page.getByText(`approved the photo of ${TOLU}`).first()).toBeVisible();
  });

  test("a photo turned down shows the parent why", async ({ page, browser }) => {
    await signInAtSchool(page, testParent());
    await openToluPhoto(page);
    await page.getByLabel(/I agree the school may use this photo/).check();
    await choose(page, "Choose from gallery", await picture(500, 600, "#10b981"), "Save photo");
    await page.getByRole("button", { name: "Save photo" }).click();
    await expect(page.getByRole("status").filter({ hasText: "Photo sent." })).toBeVisible();

    const office = await (await browser.newContext()).newPage();
    await signInAtSchool(office, person("north", "admin"));
    await office.goto(at(NORTH, "/students/photos"));
    const item = office.getByRole("listitem").filter({ hasText: TOLU });
    const sheet = office.getByRole("dialog");
    await expect(async () => {
      await item.getByRole("button", { name: "Not suitable" }).click();
      await expect(sheet).toBeVisible({ timeout: 2000 });
    }).toPass({ timeout: 20_000 });
    await sheet.getByLabel("Why can't it be used?").fill("Face not clear");
    await sheet.getByRole("button", { name: "Tell the parent" }).click();
    await expect(office.getByRole("status").filter({ hasText: "Sent." })).toBeVisible();

    await page.goto(at(NORTH, "/home"));
    await openToluPhoto(page);
    await expect(page.getByText("The school couldn't use your last photo: Face not clear")).toBeVisible();
  });
});
