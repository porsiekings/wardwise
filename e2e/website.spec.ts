// Stage 3: each school's public website and its editor.
import { expect, test, type Page } from "@playwright/test";
import { at, person, schoolHost, signInAtSchool } from "./helpers";

const NORTH = schoolHost("north");
const unique = () => Date.now().toString(36) + Math.floor(Math.random() * 1000);

/** Draws a small real PNG in the browser, so the photo upload is exercised end to end. */
async function testPng(page: Page) {
  const dataUrl = await page.evaluate(() => {
    const c = document.createElement("canvas");
    c.width = 60;
    c.height = 40;
    const g = c.getContext("2d")!;
    g.fillStyle = "#065F46";
    g.fillRect(0, 0, 60, 40);
    g.fillStyle = "#F2A516";
    g.fillRect(20, 10, 20, 20);
    return c.toDataURL("image/png");
  });
  return Buffer.from(dataUrl.split(",")[1], "base64");
}

async function editorTo(page: Page, path: string) {
  await signInAtSchool(page, person("north", "admin"));
  await page.goto(at(NORTH, path));
}

test.describe("the public website", () => {
  test("the homepage shows the school's content and the safety promise", async ({ page }) => {
    await page.goto(at(NORTH, "/"));
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Test motto for North");
    await expect(page.getByRole("heading", { name: "Know your ward is safe, every school day" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Scan the card" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "A day at North" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Our houses" })).toBeVisible();
    await page.getByRole("button", { name: "Cheer for Gold House" }).click();
    await expect(page.getByText("13 points")).toBeVisible();
  });

  test("the phone menu opens and leads to the other pages", async ({ page }) => {
    await page.goto(at(NORTH, "/"));
    await page.locator("summary", { hasText: "Menu" }).click();
    await page.locator(".menu-panel").getByRole("link", { name: "About" }).click();
    await expect(page.getByRole("heading", { name: "About North", level: 1 })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Our values" })).toBeVisible();
    for (const [path, heading] of [
      ["/admissions", "Joining North"],
      ["/news", "News and events"],
      ["/gallery", "Gallery"],
      ["/contact", "Contact North"],
    ]) {
      await page.goto(at(NORTH, path));
      await expect(page.getByRole("heading", { name: heading, level: 1 })).toBeVisible();
    }
  });

  test("another school's address shows that school, not this one", async ({ page }) => {
    await page.goto(at(schoolHost("south"), "/"));
    await expect(page.getByRole("heading", { level: 1 })).not.toHaveText("Test motto for North");
  });
});

test.describe("the website editor", () => {
  test("a teacher has no website editor", async ({ page }) => {
    await signInAtSchool(page, person("north", "teacher"));
    await expect(page.getByRole("link", { name: "Website" })).toHaveCount(0);
    await page.goto(at(NORTH, "/website"));
    await expect(page).toHaveURL(at(NORTH, "/home"));
  });

  test("the editor lists only the school's own news, never another school's", async ({ page }) => {
    await editorTo(page, "/website/news");
    await expect(page.getByText("Setup: welcome back")).toBeVisible();
    await expect(page.getByText("Setup: South open day")).toHaveCount(0);
  });

  test("changing the motto shows on the homepage straight away, and is logged", async ({ page }) => {
    const motto = `Learning together ${unique()}`;
    await editorTo(page, "/website/details");
    await page.getByRole("textbox", { name: /^Motto/ }).fill(motto);
    await page.getByRole("button", { name: "Save details" }).click();
    await expect(page.getByText("Saved. Your website shows the new details now.")).toBeVisible();
    await page.goto(at(NORTH, "/"));
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(motto);
    await page.goto(at(NORTH, "/audit"));
    await expect(page.getByText("Ade Admin changed the website's details or homepage").first()).toBeVisible();
    // Put it back for the other tests.
    await page.goto(at(NORTH, "/website/details"));
    await page.getByRole("textbox", { name: /^Motto/ }).fill("Test motto for North");
    await page.getByRole("button", { name: "Save details" }).click();
    await expect(page.getByText("Saved.")).toBeVisible();
  });

  test("a draft is private until published; typed code shows as plain text", async ({ page, browser }) => {
    test.slow();
    const title = `Sports day ${unique()}`;
    await editorTo(page, "/website/news/new");
    await page.getByLabel("Title").fill(title);
    await page.getByLabel("The story").fill("Come and cheer! <script>window.hacked = true</script>");
    await page.getByRole("button", { name: "Save as draft" }).click();
    await expect(page.getByText("Saved as a draft.")).toBeVisible();

    const visitor = await browser.newPage();
    await visitor.goto(at(NORTH, "/news"));
    await expect(visitor.getByText(title)).toHaveCount(0);

    await page.getByRole("button", { name: "Publish" }).click();
    await expect(page.getByText("Published. Visitors can see it now.")).toBeVisible();
    await visitor.goto(at(NORTH, "/news"));
    await visitor.getByText(title).click();
    await expect(visitor.getByRole("heading", { name: title })).toBeVisible();
    await expect(visitor.getByText("<script>window.hacked = true</script>")).toBeVisible();
    expect(await visitor.evaluate(() => (window as unknown as { hacked?: boolean }).hacked)).toBeUndefined();
    await visitor.close();

    await page.getByRole("button", { name: "Delete this post" }).click();
    await expect(page.getByText("The post is deleted.")).toBeVisible();
  });

  test("a gallery photo needs the permission tick, then appears on the site", async ({ page }) => {
    test.slow();
    const caption = `Prize giving ${unique()}`;
    await editorTo(page, "/website/gallery");
    const PNG = await testPng(page);
    const picker = page.locator("input[type=file]");
    await expect(picker).toBeEnabled();
    await picker.setInputFiles({ name: "photo.png", mimeType: "image/png", buffer: PNG });
    await expect(page.getByText("Tick the box to confirm you have permission to publish this photo.")).toBeVisible();

    await page.getByLabel(/I have permission to publish this photo/).check();
    await picker.setInputFiles({ name: "photo.png", mimeType: "image/png", buffer: PNG });
    await expect(page.getByRole("button", { name: "Remove photo" })).toBeVisible();
    await page.getByLabel("Caption").fill(caption);
    await page.getByRole("button", { name: "Add to gallery" }).click();
    await expect(page.getByText("Photo added to the gallery.")).toBeVisible();

    await page.goto(at(NORTH, "/gallery"));
    await expect(page.getByRole("button", { name: `Open photo: ${caption}` })).toBeVisible();

    await page.goto(at(NORTH, "/audit"));
    await expect(page.getByText("uploaded a photo, confirming permission to publish it").first()).toBeVisible();

    await page.goto(at(NORTH, "/website/gallery"));
    await page.getByRole("button", { name: `Remove: ${caption}` }).click();
    await expect(page.getByText("Photo removed from the gallery.")).toBeVisible();
  });

  test("a house added in the editor appears on the homepage", async ({ page }) => {
    const name = `Blue ${unique()}`.slice(0, 20);
    await editorTo(page, "/website/section/houses");
    await page.getByRole("button", { name: /Add a house/ }).click();
    const last = page.locator("fieldset").filter({ hasText: "House name" }).last();
    await last.getByLabel("House name").fill(name);
    await last.getByText("Blue", { exact: true }).click();
    await page.getByRole("button", { name: "Save", exact: true }).click();
    await expect(page.getByText("Saved. Your homepage shows the changes now.")).toBeVisible();
    await page.goto(at(NORTH, "/"));
    await expect(page.getByRole("heading", { name, level: 3 })).toBeVisible();
    // Tidy up: remove it again.
    await page.goto(at(NORTH, "/website/section/houses"));
    await page.locator("fieldset").filter({ hasText: "House name" }).last().getByRole("button", { name: "Remove" }).click();
    await page.getByRole("button", { name: "Save", exact: true }).click();
    await expect(page.getByText("Saved.")).toBeVisible();
  });
});
