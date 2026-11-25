// Stage 10c-4: a parent turns on gate alerts on their phone, sends a test alert, and turns them
// off; the school sees it in Messages as a push and in the activity log. 360px phone.
//
// A test browser can't reach a real push service, so the "Allow" answer and the phone's push
// address are faked in the page: a "https://push.practice.test/..." address, which the practice
// sender delivers without any network call (src/lib/messaging/push-rules.ts).
import { expect, test, type Page } from "@playwright/test";
import { at, person, schoolHost, signInAtSchool, testParent } from "./helpers";

const NORTH = schoolHost("north");

async function fakePushService(page: Page) {
  await page.addInitScript(() => {
    const KEY = "wardwise-e2e-push";
    // The phone's "Allow notifications?" question, answered Allow.
    Object.defineProperty(Notification, "permission", {
      get: () => (sessionStorage.getItem("wardwise-e2e-allowed") ? "granted" : "default"),
    });
    Notification.requestPermission = async () => {
      sessionStorage.setItem("wardwise-e2e-allowed", "1");
      return "granted";
    };
    const current = () => {
      const endpoint = sessionStorage.getItem(KEY);
      if (!endpoint) return null;
      return {
        endpoint,
        toJSON: () => ({ endpoint, keys: { p256dh: "B".repeat(87), auth: "a".repeat(22) } }),
        unsubscribe: async () => {
          sessionStorage.removeItem(KEY);
          return true;
        },
      };
    };
    PushManager.prototype.getSubscription = async function () {
      return current() as unknown as PushSubscription;
    };
    PushManager.prototype.subscribe = async function () {
      sessionStorage.setItem(KEY, `https://push.practice.test/e2e-${Math.random().toString(36).slice(2)}`);
      return current() as unknown as PushSubscription;
    };
  });
}

test.describe("parent push alerts", () => {
  test("a parent turns on alerts, sends a test alert, and turns them off", async ({ page, context }) => {
    await fakePushService(page);
    const parent = testParent();
    await signInAtSchool(page, parent);

    const card = page.getByRole("region", { name: "Gate alerts on this phone" });
    await expect(card.getByText("Off", { exact: true })).toBeVisible();
    await card.getByRole("button", { name: "Turn on alerts" }).click();
    await expect(card.getByText(/^Alerts are on for this phone/)).toBeVisible();
    await expect(card.getByText("On", { exact: true })).toBeVisible();

    // Still on after coming back.
    await page.reload();
    await expect(card.getByText(/^Alerts are on for this phone/)).toBeVisible();

    await card.getByRole("button", { name: "Send a test alert" }).click();
    await expect(card.getByRole("status")).toHaveText(/Test alert sent/);

    // The school sees the push in Messages, and the change in the activity log.
    const tab = await context.newPage();
    await tab.context().clearCookies();
    await signInAtSchool(tab, person("north", "admin"));
    await expect(async () => {
      await tab.goto(at(NORTH, `/messages?q=${encodeURIComponent(parent.name)}`));
      const row = tab.getByRole("listitem").filter({ hasText: "Test alert" }).first();
      await expect(row).toContainText("Push", { timeout: 1000 });
      await expect(row.getByText("Sent", { exact: true })).toBeVisible({ timeout: 1000 });
    }).toPass({ timeout: 20_000 });
    await tab.goto(at(NORTH, "/audit"));
    await expect(tab.getByText(`${parent.name} turned on gate alerts on`).first()).toBeVisible();
    await tab.close();

    // Back on the parent's phone: turn alerts off.
    await page.context().clearCookies();
    await signInAtSchool(page, parent);
    await card.getByRole("button", { name: "Turn off" }).click();
    await expect(card.getByRole("button", { name: "Turn on alerts" })).toBeVisible();
    await expect(card.getByText("Off", { exact: true })).toBeVisible();
  });

  test("blocked alerts and iPhones get plain instructions", async ({ page }) => {
    await page.addInitScript(() => Object.defineProperty(Notification, "permission", { get: () => "denied" }));
    await signInAtSchool(page, testParent());
    const card = page.getByRole("region", { name: "Gate alerts on this phone" });
    await expect(card.getByText(/Notifications are blocked for Wardwise on this phone/)).toBeVisible();
    await expect(card.getByRole("button")).toHaveCount(0);

    await page.addInitScript(() => {
      Object.defineProperty(navigator, "userAgent", { get: () => "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)" });
      delete (window as { PushManager?: unknown }).PushManager;
    });
    await page.reload();
    await expect(card.getByText(/On iPhone, first add Wardwise to your home screen/)).toBeVisible();
  });
});
