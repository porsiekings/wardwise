// Design quality standard (DECISIONS.md, 23 October 2026), points 1 to 3:
// every screen at every size, with touch, mouse and keyboard, meeting WCAG 2.2 AA.
// `npm run screenshots` also saves phone, tablet and laptop screenshots to screenshots/.
import { mkdirSync } from "node:fs";
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Browser, type BrowserContextOptions, type Page } from "@playwright/test";
import { at, CONSOLE, ROOT, signInAsOwner } from "./helpers";

const SIZES = [
  { name: "phone", width: 360, height: 740 },
  { name: "phone-landscape", width: 740, height: 360 },
  { name: "tablet", width: 768, height: 1024 },
  { name: "laptop", width: 1024, height: 768 },
  { name: "desktop", width: 1440, height: 900 },
] as const;

const SCREENSHOT_SIZES = new Set(["phone", "tablet", "laptop"]);
const WCAG_TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];

type Screen = { name: string; path: (ctx: { schoolId: string }) => string; host: string; owner?: boolean };

const SCREENS: Screen[] = [
  { name: "home", host: ROOT, path: () => "/" },
  { name: "school-samdeb", host: `samdeb.${ROOT}`, path: () => "/" },
  { name: "school-not-found", host: `nope.${ROOT}`, path: () => "/" },
  { name: "console-sign-in", host: CONSOLE, path: () => "/sign-in" },
  { name: "console-schools", host: CONSOLE, path: () => "/", owner: true },
  { name: "console-add-school", host: CONSOLE, path: () => "/schools/new", owner: true },
  { name: "console-edit-school", host: CONSOLE, path: ({ schoolId }) => `/schools/${schoolId}`, owner: true },
  { name: "console-log", host: CONSOLE, path: () => "/log", owner: true },
];

let ownerState: BrowserContextOptions["storageState"];
let schoolId = "";

test.beforeAll(async ({ browser }) => {
  const context = await browser.newContext();
  const page = await context.newPage();
  await signInAsOwner(page);
  const href = await page.getByRole("link", { name: /Samdeb School/ }).getAttribute("href");
  schoolId = href!.split("/").pop()!;
  ownerState = await context.storageState();
  await context.close();
});

async function open(browser: Browser, screen: Screen, size: (typeof SIZES)[number]) {
  const touch = size.width < 768 || size.name === "phone-landscape";
  const context = await browser.newContext({
    viewport: { width: size.width, height: size.height },
    isMobile: touch,
    hasTouch: touch,
    storageState: screen.owner ? ownerState : undefined,
  });
  const page = await context.newPage();
  await page.goto(at(screen.host, screen.path({ schoolId })));
  // Wait until loading placeholders have been replaced by real content.
  await expect(page.locator('[role="status"][aria-live="polite"]')).toHaveCount(0);
  await page.waitForLoadState("load");
  await page.evaluate(() => document.fonts.ready);
  return { context, page };
}

/** Problems a person would see: sideways scroll, content cut off, things on top of each other, small targets. */
async function layoutProblems(page: Page) {
  return page.evaluate(() => {
    const problems: string[] = [];
    const vw = document.documentElement.clientWidth;
    const overflow = document.documentElement.scrollWidth - vw;
    if (overflow > 0) problems.push(`sideways scroll of ${overflow}px`);

    const isVisible = (el: Element) => {
      const r = el.getBoundingClientRect();
      const s = getComputedStyle(el);
      return r.width > 0 && r.height > 0 && s.visibility !== "hidden" && s.display !== "none";
    };
    const describe = (el: Element) =>
      `${el.tagName.toLowerCase()} "${(el.textContent ?? "").trim().slice(0, 30)}"`;
    const devTools = (el: Element) => el.closest("nextjs-portal") !== null;

    const items = Array.from(
      document.body.querySelectorAll("a, button, input, select, textarea, label, h1, h2, h3, p, li"),
    ).filter((el) => isVisible(el) && !devTools(el));

    for (const el of items) {
      const r = el.getBoundingClientRect();
      if (r.left < -1 || r.right > vw + 1) problems.push(`${describe(el)} is cut off at the edge`);
    }

    for (let i = 0; i < items.length; i++) {
      for (let j = i + 1; j < items.length; j++) {
        const a = items[i], b = items[j];
        if (a.contains(b) || b.contains(a)) continue;
        const ra = a.getBoundingClientRect(), rb = b.getBoundingClientRect();
        const w = Math.min(ra.right, rb.right) - Math.max(ra.left, rb.left);
        const h = Math.min(ra.bottom, rb.bottom) - Math.max(ra.top, rb.top);
        if (w > 1 && h > 1) problems.push(`${describe(a)} overlaps ${describe(b)}`);
      }
    }

    // DESIGN.md: every tap target at least 48px tall. Links inside sentences are exempt (WCAG 2.5.8).
    for (const el of items) {
      if (!el.matches("button, input, select, textarea, a")) continue;
      if (el.matches("a") && getComputedStyle(el).display === "inline") continue;
      const h = el.getBoundingClientRect().height;
      if (h < 47.5) problems.push(`${describe(el)} is only ${Math.round(h)}px tall`);
    }
    return problems;
  });
}

/** Tabs through the page: every stop must show the focus outline. */
async function keyboardProblems(page: Page) {
  const problems: string[] = [];
  for (let i = 0; i < 25; i++) {
    await page.keyboard.press("Tab");
    const focus = await page.evaluate(() => {
      const el = document.activeElement;
      if (!el || el === document.body || el.closest("nextjs-portal") || el.tagName === "NEXTJS-PORTAL") {
        return null;
      }
      const s = getComputedStyle(el);
      return {
        what: `${el.tagName.toLowerCase()} "${(el.textContent ?? "").trim().slice(0, 30)}"`,
        visible: s.outlineStyle !== "none" && parseFloat(s.outlineWidth) >= 2,
      };
    });
    if (focus && !focus.visible) problems.push(`${focus.what} has no visible focus outline`);
  }
  return problems;
}

for (const screen of SCREENS) {
  test(`${screen.name}: looks right at every size, meets WCAG 2.2 AA, works by keyboard`, async ({ browser }) => {
    for (const size of SIZES) {
      await test.step(size.name, async () => {
        const { context, page } = await open(browser, screen, size);

        expect(await layoutProblems(page), `layout at ${size.name}`).toEqual([]);

        if (size.name === "phone" || size.name === "laptop") {
          const axe = await new AxeBuilder({ page }).withTags(WCAG_TAGS).exclude("nextjs-portal").analyze();
          const found = axe.violations.map((v) => `${v.id}: ${v.help} (${v.nodes.length})`);
          expect(found, `WCAG at ${size.name}`).toEqual([]);
        }
        const wantShots = process.env.SCREENSHOTS || process.env.npm_lifecycle_event === "screenshots";
        if (wantShots && SCREENSHOT_SIZES.has(size.name)) {
          mkdirSync("screenshots", { recursive: true });
          // Hide the developer toolbar: it only exists on the dev server, never for visitors.
          await page.addStyleTag({ content: "nextjs-portal { display: none !important; }" });
          await page.screenshot({ path: `screenshots/${screen.name}-${size.name}.png`, fullPage: true });
        }
        if (size.name === "laptop") {
          expect(await keyboardProblems(page), "keyboard focus").toEqual([]);
        }
        await context.close();
      });
    }
  });
}

test("reduce motion switches animations off", async ({ browser }) => {
  const context = await browser.newContext({ reducedMotion: "reduce", storageState: ownerState });
  const page = await context.newPage();
  await page.goto(at(CONSOLE, "/"));
  await expect(page.getByRole("heading", { name: "Schools" })).toBeVisible();
  const longest = await page.evaluate(() =>
    Math.max(
      0,
      ...Array.from(document.querySelectorAll("*")).flatMap((el) => {
        const s = getComputedStyle(el);
        return [...s.animationDuration.split(","), ...s.transitionDuration.split(",")].map(
          (d) => parseFloat(d) * (d.trim().endsWith("ms") ? 1 : 1000),
        );
      }),
    ),
  );
  expect(longest).toBeLessThan(1);
  await context.close();
});

test("the checks really catch problems (self-test with planted faults)", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await page.setContent(`
    <style>
      a:focus-visible { outline: 3px solid black; }
      #tiny:focus-visible { outline: none; }
    </style>
    <main>
      <a href="#" style="display:block;height:48px">Fine link</a>
      <p style="width:600px">Too wide</p>
      <button id="tiny" style="height:20px">Tiny</button>
      <p style="margin-top:-40px">Overlapping text</p>
    </main>`);
  const layout = (await layoutProblems(page)).join("\n");
  expect(layout).toMatch(/sideways scroll/);
  expect(layout).toMatch(/"Too wide" is cut off/);
  expect(layout).toMatch(/"Tiny" is only 20px tall/);
  expect(layout).toMatch(/overlaps/);
  const keyboard = (await keyboardProblems(page)).join("\n");
  expect(keyboard).toMatch(/"Tiny" has no visible focus outline/);
  expect(keyboard).not.toMatch(/Fine link/);
});
