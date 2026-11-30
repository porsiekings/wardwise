// Design quality standard (DECISIONS.md, 23 October 2026), points 1 to 3:
// every screen at every size, with touch, mouse and keyboard, meeting WCAG 2.2 AA.
// `npm run screenshots` also saves phone, tablet and laptop screenshots to screenshots/.
import { mkdirSync } from "node:fs";
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Browser, type BrowserContextOptions, type Page } from "@playwright/test";
import { textOnColourProblems } from "./contrast";
import { at, CONSOLE, person, ROOT, schoolHost, signInAsOwner, signInAtSchool, testParent } from "./helpers";

const SIZES = [
  { name: "phone", width: 360, height: 740 },
  { name: "phone-landscape", width: 740, height: 360 },
  { name: "tablet", width: 768, height: 1024 },
  { name: "laptop", width: 1024, height: 768 },
  { name: "desktop", width: 1440, height: 900 },
] as const;

const SCREENSHOT_SIZES = new Set(["phone", "tablet", "laptop"]);
const WCAG_TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];

// "codeStep": a school admin after the password, before the two-step code (Stage 10).
type SignedInAs = "owner" | "admin" | "teacher" | "parent" | "gate" | "codeStep";
type Context = { schoolId: string; teacherId: string; studentId: string; guardianId: string };
type Screen = { name: string; path: (ctx: Context) => string; host: string; as?: SignedInAs };
const NORTH = schoolHost("north");

const SCREENS: Screen[] = [
  { name: "home", host: ROOT, path: () => "/" },
  { name: "school-samdeb", host: `samdeb.${ROOT}`, path: () => "/" },
  { name: "school-not-found", host: `nope.${ROOT}`, path: () => "/" },
  { name: "console-sign-in", host: CONSOLE, path: () => "/sign-in" },
  { name: "console-schools", host: CONSOLE, path: () => "/", as: "owner" },
  { name: "console-add-school", host: CONSOLE, path: () => "/schools/new", as: "owner" },
  { name: "console-edit-school", host: CONSOLE, path: ({ schoolId }) => `/schools/${schoolId}`, as: "owner" },
  { name: "console-log", host: CONSOLE, path: () => "/log", as: "owner" },
  // Stage 2: each school's own sign-in and staff pages.
  { name: "school-sign-in", host: NORTH, path: () => "/sign-in" },
  { name: "school-forgot-password", host: NORTH, path: () => "/forgot-password" },
  { name: "school-change-password", host: NORTH, path: () => "/change-password", as: "teacher" },
  { name: "school-two-step-code", host: NORTH, path: () => "/two-step", as: "codeStep" },
  { name: "school-your-photo", host: NORTH, path: () => "/your-photo?first=1", as: "teacher" },
  { name: "school-home-teacher", host: NORTH, path: () => "/home", as: "teacher" },
  { name: "school-home-admin", host: NORTH, path: () => "/home", as: "admin" },
  { name: "school-people", host: NORTH, path: () => "/people", as: "admin" },
  { name: "school-add-person", host: NORTH, path: () => "/people/new", as: "admin" },
  { name: "school-person", host: NORTH, path: ({ teacherId }) => `/people/${teacherId}`, as: "admin" },
  // Step 6: staff profiles.
  { name: "staff-certificates", host: NORTH, path: ({ teacherId }) => `/people/${teacherId}/records`, as: "admin" },
  { name: "subjects", host: NORTH, path: () => "/settings/subjects", as: "admin" },
  { name: "my-profile", host: NORTH, path: () => "/profile", as: "teacher" },
  // Step 7: chats.
  { name: "chats-parent", host: NORTH, path: () => "/chats", as: "parent" },
  { name: "chats-new-parent", host: NORTH, path: () => "/chats/new", as: "parent" },
  { name: "chats-new-teacher", host: NORTH, path: () => "/chats/new", as: "teacher" },
  { name: "chats-all", host: NORTH, path: () => "/chats?view=all", as: "admin" },
  // Step 8: academics and results.
  { name: "scores-teacher", host: NORTH, path: () => "/scores", as: "teacher" },
  { name: "results-admin", host: NORTH, path: () => "/results", as: "admin" },
  { name: "grading", host: NORTH, path: () => "/settings/grading", as: "admin" },
  { name: "card-designs", host: NORTH, path: () => "/settings/cards", as: "admin" },
  { name: "child-academics-parent", host: NORTH, path: ({ studentId }) => `/children/${studentId}`, as: "parent" },
  // Step 9: photos by parents.
  { name: "my-profile-parent", host: NORTH, path: () => "/my-profile", as: "parent" },
  { name: "child-photo-parent", host: NORTH, path: ({ studentId }) => `/children/${studentId}/photo`, as: "parent" },
  { name: "photos-to-approve", host: NORTH, path: () => "/students/photos", as: "admin" },
  { name: "school-audit-log", host: NORTH, path: () => "/audit", as: "admin" },
  // Stage 3: the public website (Version 4 design) and its editor.
  { name: "site-home", host: NORTH, path: () => "/" },
  { name: "site-about", host: NORTH, path: () => "/about" },
  { name: "site-admissions", host: NORTH, path: () => "/admissions" },
  { name: "site-news", host: NORTH, path: () => "/news" },
  { name: "site-gallery", host: NORTH, path: () => "/gallery" },
  { name: "site-contact", host: NORTH, path: () => "/contact" },
  { name: "website-editor", host: NORTH, path: () => "/website", as: "admin" },
  { name: "website-details", host: NORTH, path: () => "/website/details", as: "admin" },
  { name: "website-houses", host: NORTH, path: () => "/website/section/houses", as: "admin" },
  { name: "website-day", host: NORTH, path: () => "/website/section/day", as: "admin" },
  { name: "website-about-page", host: NORTH, path: () => "/website/pages/about", as: "admin" },
  { name: "website-news", host: NORTH, path: () => "/website/news", as: "admin" },
  { name: "website-news-new", host: NORTH, path: () => "/website/news/new", as: "admin" },
  { name: "website-gallery", host: NORTH, path: () => "/website/gallery", as: "admin" },
  // Stage 4: classes, students, parents and import.
  { name: "classes", host: NORTH, path: () => "/classes", as: "admin" },
  { name: "students", host: NORTH, path: () => "/students", as: "admin" },
  { name: "student-new", host: NORTH, path: () => "/students/new", as: "admin" },
  { name: "student-record", host: NORTH, path: ({ studentId }) => `/students/${studentId}`, as: "admin" },
  { name: "student-edit", host: NORTH, path: ({ studentId }) => `/students/${studentId}/edit`, as: "admin" },
  { name: "students-import", host: NORTH, path: () => "/students/import", as: "admin" },
  { name: "guardian-record", host: NORTH, path: ({ guardianId }) => `/guardians/${guardianId}`, as: "admin" },
  { name: "my-class", host: NORTH, path: () => "/my-class", as: "teacher" },
  { name: "home-parent", host: NORTH, path: () => "/home", as: "parent" },
  // Stage 5: ID cards.
  { name: "id-cards", host: NORTH, path: () => "/cards", as: "admin" },
  // Stage 6: the gate.
  { name: "gate", host: NORTH, path: () => "/gate", as: "gate" },
  { name: "gate-today", host: NORTH, path: () => "/today", as: "admin" },
  { name: "school-times", host: NORTH, path: () => "/settings/times", as: "admin" },
  // Stage 7: parent messages (practice mode).
  { name: "messages", host: NORTH, path: () => "/messages", as: "admin" },
  { name: "message-wording", host: NORTH, path: () => "/settings/messages", as: "admin" },
  // Stage 8: attendance and reports.
  { name: "reports", host: NORTH, path: () => "/reports?range=custom&from=2026-11-02&to=2026-11-06", as: "admin" },
  { name: "reports-teacher", host: NORTH, path: () => "/reports", as: "teacher" },
  { name: "school-calendar", host: NORTH, path: () => "/settings/calendar", as: "admin" },
  // Stage 9: settings in one place.
  { name: "settings", host: NORTH, path: () => "/settings", as: "admin" },
  { name: "student-attendance", host: NORTH, path: ({ studentId }) => `/students/${studentId}?tab=attendance&month=2026-11`, as: "admin" },
];

const signedIn: Partial<Record<SignedInAs, BrowserContextOptions["storageState"]>> = {};
const ids: Context = { schoolId: "", teacherId: "", studentId: "", guardianId: "" };

test.beforeAll(async ({ browser }) => {
  for (const as of ["owner", "admin", "teacher", "parent", "gate", "codeStep"] as const) {
    const context = await browser.newContext();
    const page = await context.newPage();
    if (as === "owner") {
      await signInAsOwner(page);
      const href = await page.getByRole("link", { name: /Samdeb School/ }).getAttribute("href");
      ids.schoolId = href!.split("/").pop()!;
    } else if (as === "parent") {
      await signInAtSchool(page, testParent());
    } else if (as === "codeStep") {
      const ade = person("north", "admin");
      await page.goto(at(NORTH, "/sign-in"));
      await page.getByLabel("Email or phone number").fill(ade.login);
      await page.getByLabel("Password").fill(ade.password);
      await page.getByRole("button", { name: "Sign in" }).click();
      await page.getByRole("heading", { name: "Enter your code" }).waitFor();
    } else {
      await signInAtSchool(page, person("north", as));
      if (as === "admin") {
        await page.goto(at(NORTH, "/people"));
        const href = await page.getByRole("link", { name: /Tayo Teacher/ }).getAttribute("href");
        ids.teacherId = href!.split("/").pop()!;
        await page.goto(at(NORTH, "/students?q=Setup+Tolu+North"));
        const student = await page.getByRole("link", { name: /Setup Tolu North/ }).getAttribute("href");
        ids.studentId = student!.split("?")[0].split("/").pop()!;
        await page.goto(at(NORTH, student!));
        const guardian = await page.locator('a[href*="/guardians/"]').first().getAttribute("href");
        ids.guardianId = guardian!.split("/").pop()!;
      }
    }
    signedIn[as] = await context.storageState();
    await context.close();
  }
});

async function open(browser: Browser, screen: Screen, size: (typeof SIZES)[number]) {
  const touch = size.width < 768 || size.name === "phone-landscape";
  const context = await browser.newContext({
    viewport: { width: size.width, height: size.height },
    isMobile: touch,
    hasTouch: touch,
    storageState: screen.as ? signedIn[screen.as] : undefined,
  });
  const page = await context.newPage();
  await page.goto(at(screen.host, screen.path(ids)));
  // A signed-in screen must not have bounced to a sign-in page.
  if (screen.as) await expect(page).toHaveURL(at(screen.host, screen.path(ids)));
  // Wait until loading placeholders have been replaced by real content.
  await expect(page.locator('[role="status"][aria-live="polite"]')).toHaveCount(0);
  await page.waitForLoadState("load");
  await page.evaluate(() => document.fonts.ready);
  // Long pages lay out lower sections only as the visitor scrolls near them
  // (content-visibility). Lay everything out now, so each section is measured at the
  // size a visitor sees, not at its placeholder height.
  await page.addStyleTag({ content: "* { content-visibility: visible !important; }" });
  return { context, page };
}

/** Problems a person would see: sideways scroll, content cut off, things on top of each other, small targets. */
async function layoutProblems(page: Page) {
  return page.evaluate(() => {
    const problems: string[] = [];
    const vw = document.documentElement.clientWidth;
    const overflow = document.documentElement.scrollWidth - vw;
    if (overflow > 0) problems.push(`sideways scroll of ${overflow}px`);

    // checkVisibility also hides what sits inside a closed <details> (such as a phone menu).
    // 1px boxes are visually hidden on purpose (skip links, a file input behind its label).
    const isVisible = (el: Element) => {
      const r = el.getBoundingClientRect();
      return r.width > 1 && r.height > 1 && el.checkVisibility({ visibilityProperty: true });
    };
    // Items in a strip that scrolls sideways on purpose (time tabs, photo panels) are
    // scrolled out of view, not cut off. Overlaps there are hidden by the strip too.
    const scroller = (el: Element) => {
      for (let p = el.parentElement; p; p = p.parentElement) {
        const o = getComputedStyle(p).overflowX;
        if (o === "auto" || o === "scroll") return p;
      }
      return null;
    };
    const outOfView = (el: Element) => {
      const box = scroller(el)?.getBoundingClientRect();
      if (!box) return false;
      const r = el.getBoundingClientRect();
      return r.left < box.left - 1 || r.right > box.right + 1;
    };
    const describe = (el: Element) =>
      `${el.tagName.toLowerCase()} "${(el.textContent ?? "").trim().slice(0, 30)}"`;
    const devTools = (el: Element) => el.closest("nextjs-portal") !== null;

    const items = Array.from(
      document.body.querySelectorAll("a, button, input, select, textarea, label, h1, h2, h3, p, li"),
    ).filter((el) => isVisible(el) && !devTools(el) && !outOfView(el));

    for (const el of items) {
      const r = el.getBoundingClientRect();
      if (r.left < -1 || r.right > vw + 1) problems.push(`${describe(el)} is cut off at the edge`);
    }

    // The phone bottom bar floats over the page on purpose, so it isn't an overlap. What matters
    // is that the page leaves room below its last line, so everything can scroll clear of the bar.
    const bar = document.querySelector("[data-app-bar]");
    const inBar = (el: Element) => bar !== null && bar.contains(el);
    const main = document.querySelector("main");
    if (bar && main && isVisible(bar)) {
      const room = parseFloat(getComputedStyle(main).paddingBottom);
      const barHeight = bar.getBoundingClientRect().height;
      if (room < barHeight) problems.push(`the page leaves ${room}px below its content, but the bottom bar is ${Math.round(barHeight)}px tall`);
    }

    for (let i = 0; i < items.length; i++) {
      for (let j = i + 1; j < items.length; j++) {
        const a = items[i], b = items[j];
        if (a.contains(b) || b.contains(a)) continue;
        if (inBar(a) !== inBar(b)) continue;
        // Cards stacked like a wallet (a parent's children, look D) overlap on purpose: each one's
        // top strip, with the name and today's status, stays in view.
        const stack = a.closest("[data-stack]");
        if (stack && stack === b.closest("[data-stack]")) continue;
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
      // A tick box or radio's target is its whole label when the label wraps it.
      const target = el.matches("input[type=radio], input[type=checkbox]") ? (el.closest("label") ?? el) : el;
      const h = target.getBoundingClientRect().height;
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
          // Signed-in pages: text on the coloured header and cards, measured on the real pixels.
          if (screen.as) expect(await textOnColourProblems(page, axe), `text on colour at ${size.name}`).toEqual([]);
        }
        const wantShots = process.env.SCREENSHOTS || process.env.npm_lifecycle_event === "screenshots";
        if (wantShots && SCREENSHOT_SIZES.has(size.name)) {
          mkdirSync("screenshots", { recursive: true });
          // Hide the developer toolbar: it only exists on the dev server, never for visitors.
          await page.addStyleTag({ content: "nextjs-portal { display: none !important; }" });
          // Photos load as a visitor scrolls; load them all now so the full-page picture has no gaps.
          await page.evaluate(async () => {
            const images = Array.from(document.images);
            for (const img of images) img.loading = "eager";
            await Promise.all(
              images.map((img) => (img.complete ? null : new Promise((done) => img.addEventListener("load", done, { once: true })))),
            );
          });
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
  const context = await browser.newContext({ reducedMotion: "reduce", storageState: signedIn.owner });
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
