// Step 7: chats at 360px. A parent writes to their child's class teacher; the teacher sees it as
// new and replies; the parent reads the reply; the school opens the chat, which the audit log shows.
import { expect, test } from "@playwright/test";
import { at, person, schoolHost, signInAtSchool, testParent } from "./helpers";

const NORTH = schoolHost("north");
const TEACHER = () => person("north", "teacher");

test.describe.serial("chats", () => {
  test("a parent writes to their child's class teacher", async ({ page }) => {
    await signInAtSchool(page, testParent());
    await page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: /Chats/ }).click();
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Chats");
    await page.getByRole("link", { name: "New chat" }).first().click();

    const teacher = page.getByRole("listitem").filter({ hasText: TEACHER().name });
    await expect(teacher).toContainText("Class teacher, Setup (JSS 1A)");
    await teacher.getByRole("button", { name: `Write to ${TEACHER().name}` }).click();
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(TEACHER().name);
    await expect(page.getByRole("region", { name: "Write a message" })).toContainText("The school can read chats to keep children safe.");

    await page.getByLabel("Your message").fill("Good morning. How is Tolu settling in?");
    await page.getByRole("button", { name: "Send" }).click();
    await expect(page.getByRole("list", { name: "Messages" })).toContainText("Good morning. How is Tolu settling in?");
    await expect(page.getByLabel("Your message")).toHaveValue("");
  });

  test("the teacher sees it as new and replies", async ({ page }) => {
    await signInAtSchool(page, TEACHER());
    await page.goto(at(NORTH, "/chats"));
    const row = page.getByRole("listitem").filter({ hasText: "Setup Mother North" });
    await expect(row).toContainText("Good morning. How is Tolu settling in?");
    await expect(row.getByText("1", { exact: true })).toBeVisible();
    await row.getByRole("link").click();
    await page.getByLabel("Your message").fill("She is doing well, and loves Mathematics.");
    await page.getByRole("button", { name: "Send" }).click();
    await expect(page.getByRole("list", { name: "Messages" })).toContainText("She is doing well, and loves Mathematics.");

    // Read now: nothing new in the list.
    await page.goto(at(NORTH, "/chats"));
    await expect(page.getByRole("listitem").filter({ hasText: "Setup Mother North" })).toContainText("You: She is doing well");
  });

  test("the parent reads the reply", async ({ page }) => {
    await signInAtSchool(page, testParent());
    await expect(page.getByRole("link", { name: /1 new message/ })).toBeVisible();
    await page.goto(at(NORTH, "/chats"));
    await page.getByRole("listitem").filter({ hasText: TEACHER().name }).getByRole("link").click();
    await expect(page.getByRole("list", { name: "Messages" })).toContainText("She is doing well, and loves Mathematics.");
  });

  test("the school can open the chat, and that is recorded", async ({ page }) => {
    await signInAtSchool(page, person("north", "admin"));
    await page.goto(at(NORTH, "/chats?view=all"));
    await page.getByRole("link", { name: new RegExp(`Setup Mother North and ${TEACHER().name}`) }).click();
    await expect(page.getByText("You're reading as the school")).toBeVisible();
    await expect(page.getByRole("list", { name: "Messages" })).toContainText("She is doing well, and loves Mathematics.");
    await expect(page.getByLabel("Your message")).toHaveCount(0);

    await page.goto(at(NORTH, "/audit"));
    await expect(page.getByText(`read the chat between Setup Mother North and ${TEACHER().name}`).first()).toBeVisible();
  });
});
