// Stage 10b: Wardwise's own front page on a 360px phone.
import { expect, test } from "@playwright/test";
import { at, ROOT } from "./helpers";

test("the front page tells a proprietor what Wardwise does, what's ready and how to get in touch", async ({ page }) => {
  await page.goto(at(ROOT, "/"));
  await expect(page.getByRole("heading", { level: 1, name: "From the school gate to the report card." })).toBeVisible();
  await expect(page).toHaveTitle(/Wardwise: school management/);

  // Every moment of the school day says honestly whether it works today.
  const day = page.getByRole("region", { name: "A school day with Wardwise" });
  await expect(day.getByText("Available now").first()).toBeVisible();
  await expect(day.getByText("Coming soon").first()).toBeVisible();
  await expect(day.getByRole("heading", { name: "The gate opens" })).toBeVisible();
  // What the app does today says "Available now"; what is still to come says "Coming soon".
  const moment = (title: string) => day.getByRole("listitem").filter({ has: page.getByRole("heading", { name: title }) });
  await expect(moment("Results and report cards")).toContainText("Available now");
  await expect(moment("Parent-teacher chats")).toContainText("Available now");
  await expect(moment("Fees and receipts")).toContainText("Coming soon");

  // Everyone in the school has their own Wardwise: all six roles.
  const roles = page.getByRole("region", { name: "Everyone in the school has their own Wardwise" });
  for (const who of ["Proprietor", "School admin", "Teacher", "Gate officer", "Parent", "Student"]) {
    await expect(roles.getByRole("heading", { name: who, exact: true })).toBeVisible();
  }

  // The top bar takes you to the demo school on a phone; the section links show on wider screens.
  const bar = page.getByRole("navigation", { name: "Wardwise" });
  await expect(bar.getByRole("link", { name: "See a demo school" })).toBeVisible();
  await page.setViewportSize({ width: 1024, height: 800 });
  await bar.getByRole("link", { name: "Safety" }).click();
  await expect(page).toHaveURL(/#safe$/);
  await expect(page.getByRole("heading", { name: "Children's data, kept safe" })).toBeInViewport();
  await page.setViewportSize({ width: 360, height: 740 });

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
