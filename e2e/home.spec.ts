import { expect, test } from "@playwright/test";

test("home page loads on a 360px phone", async ({ page }) => {
  await page.goto("/");
  await expect(
    page.getByRole("heading", { level: 1, name: "From the school gate to the report card." }),
  ).toBeVisible();
});

test("no sideways scrolling at 360px", async ({ page }) => {
  await page.goto("/");
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);
});

test("no visible text is smaller than 14px", async ({ page }) => {
  await page.goto("/");
  const tooSmall = await page.evaluate(() =>
    Array.from(document.body.querySelectorAll<HTMLElement>("*"))
      .filter((el) =>
        Array.from(el.childNodes).some(
          (n) => n.nodeType === Node.TEXT_NODE && n.textContent!.trim() !== "",
        ),
      )
      .filter((el) => el.offsetParent !== null)
      .map((el) => ({ text: el.textContent!.trim(), size: parseFloat(getComputedStyle(el).fontSize) }))
      .filter((t) => t.size < 14),
  );
  expect(tooSmall).toEqual([]);
});

test("the add-to-home-screen manifest is served", async ({ request }) => {
  const res = await request.get("/manifest.webmanifest");
  expect(res.ok()).toBeTruthy();
  expect((await res.json()).name).toBe("Wardwise");
});
