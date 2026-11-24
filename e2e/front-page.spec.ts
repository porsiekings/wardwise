// Stage 10b: Wardwise's own front page on a 360px phone.
import { expect, test } from "@playwright/test";
import { at, ROOT } from "./helpers";

test("the front page tells a proprietor what Wardwise does, what's ready and how to get in touch", async ({ page }) => {
  await page.goto(at(ROOT, "/"));
  await expect(page.getByRole("heading", { level: 1, name: "From the school gate to the report card." })).toBeVisible();
  await expect(page).toHaveTitle(/Wardwise: school management/);

  // Every moment of the school day says honestly whether it works today.
  const day = page.getByRole("region", { name: "A day at school with Wardwise" });
  await expect(day.getByText("Available now").first()).toBeVisible();
  await expect(day.getByText("Coming soon").first()).toBeVisible();
  await expect(day.getByRole("heading", { name: "The gate opens" })).toBeVisible();

  // The demo school.
  const demo = page.getByRole("link", { name: "See a demo school" }).first();
  await expect(demo).toHaveAttribute("href", /samdeb/);

  // WhatsApp opens a chat with a ready message (GitHub's tests use a made-up number).
  const whatsapp = page.getByRole("link", { name: "Chat with us on WhatsApp" });
  if (process.env.WARDWISE_WHATSAPP) {
    await expect(whatsapp.first()).toHaveAttribute("href", /^https:\/\/wa\.me\/234\d{10}\?text=Hello/);
    await expect(whatsapp.first()).toHaveAttribute("target", "_blank");
  } else {
    await expect(whatsapp).toHaveCount(0);
  }
});
