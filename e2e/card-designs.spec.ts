// Step 10: ID card designs. Uses the south school, so the north school's card tests keep Classic.
import { expect, test } from "@playwright/test";
import { PDFDocument } from "pdf-lib";
import { at, fetchInPage, person, schoolHost, signInAtSchool } from "./helpers";

const SOUTH = schoolHost("south");

test.describe.configure({ mode: "serial" });

test.describe("ID card designs", () => {
  test("an admin picks a design: the preview and the printed cards follow it, and it's logged", async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 800 });
    await signInAtSchool(page, person("south", "admin"));
    await page.goto(at(SOUTH, "/settings/cards"));
    await expect(page.getByRole("heading", { name: "ID card design", level: 1 })).toBeVisible();
    await expect(page.getByRole("radio", { name: /^Classic band/ })).toBeChecked();
    await expect(page.getByRole("button", { name: "This design is in use" })).toBeDisabled();

    // Hydration can lag behind the first click on a slow laptop.
    await expect(async () => {
      await page.getByRole("radio", { name: /^Portrait/ }).check();
      await expect(page.getByRole("button", { name: "Use this design" })).toBeEnabled({ timeout: 1000 });
    }).toPass();
    await page.getByRole("button", { name: "Use this design" }).click();
    await expect(page.getByText("Portrait saved. Cards and day passes print in this design from now on.")).toBeVisible();
    await expect(page.getByRole("radio", { name: /^Portrait/ })).toBeChecked();

    await page.goto(at(SOUTH, "/cards"));
    const make = page.getByRole("button", { name: /^Make cards for/ });
    if (await make.isVisible()) {
      await make.click();
      await expect(page.getByText(/Ready to print|already has a card/)).toBeVisible();
    }
    await expect(page.locator('[data-design="portrait"]')).toBeVisible();
    await expect(page.getByText(/Portrait design\./)).toBeVisible();

    // Printed at card size, the card now stands upright (54 x 85.6 mm); on A4, 9 to a sheet.
    const single = await fetchInPage(page, "/cards/print?which=all&format=single");
    expect(single.type).toBe("application/pdf");
    const card = (await PDFDocument.load(new Uint8Array(single.body))).getPage(0);
    expect([Math.round(card.getWidth()), Math.round(card.getHeight())]).toEqual([153, 243]);

    await page.goto(at(SOUTH, "/audit"));
    await expect(page.getByText(/changed the ID card design to Portrait/).first()).toBeVisible();

    // Back to Classic for the other tests.
    await page.goto(at(SOUTH, "/settings/cards"));
    await expect(async () => {
      await page.getByRole("radio", { name: /^Classic band/ }).check();
      await expect(page.getByRole("button", { name: "Use this design" })).toBeEnabled({ timeout: 1000 });
    }).toPass();
    await page.getByRole("button", { name: "Use this design" }).click();
    await expect(page.getByText("Classic band saved.", { exact: false })).toBeVisible();
  });

  test("teachers can't change the design", async ({ page }) => {
    await signInAtSchool(page, person("south", "teacher"));
    await page.goto(at(SOUTH, "/settings/cards"));
    await expect(page).toHaveURL(at(SOUTH, "/home"));
  });
});
