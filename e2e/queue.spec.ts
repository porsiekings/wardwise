// Stage 10: the morning rush (PRD section 18). 100 students queue at one gate on a 360px phone
// with a handheld scanner. Every scan must be confirmed with the right name within 2 seconds,
// all 100 inside 10 minutes, and the school's records must hold exactly one arrival each,
// with a practice message queued for every parent.
import { createClient } from "@supabase/supabase-js";
import { expect, test } from "@playwright/test";
import { person, signInAtSchool } from "./helpers";

type QueueStudent = { id: string; name: string; token: string };
const queue = () => JSON.parse(process.env.E2E_QUEUE!) as QueueStudent[];

test("PRD 18: 100 students pass one gate in under 10 minutes, each confirmed within 2 seconds, none lost or doubled", async ({ page }) => {
  test.setTimeout(12 * 60_000);
  const students = queue();
  expect(students).toHaveLength(100);
  await signInAtSchool(page, person("north", "gate"));
  await expect(page.getByText("Ready to scan")).toBeVisible();

  const result = page.locator("#gate-result");
  const times: number[] = [];
  const started = Date.now();
  for (const s of students) {
    // A handheld scanner types fast and presses Enter.
    await page.keyboard.type(s.token, { delay: 2 });
    const t0 = Date.now();
    await page.keyboard.press("Enter");
    await expect(result.getByText(s.name, { exact: true })).toBeVisible({ timeout: 5000 });
    await expect(result.getByText("Checked in", { exact: true })).toBeVisible();
    times.push(Date.now() - t0);
  }
  const total = Date.now() - started;
  const sorted = [...times].sort((a, b) => a - b);
  const median = sorted[Math.floor(sorted.length / 2)];
  const slowest = sorted[sorted.length - 1];
  console.log(`Queue of 100: total ${(total / 1000).toFixed(1)}s, median ${median} ms, slowest ${slowest} ms`);
  test.info().annotations.push({ type: "queue", description: `total ${Math.round(total / 1000)}s, median ${median} ms, slowest ${slowest} ms` });

  expect(total, "all 100 inside 10 minutes").toBeLessThan(10 * 60_000);
  expect(slowest, "every scan confirmed within 2 seconds").toBeLessThan(2000);

  // The records: exactly one arrival per student, and a practice message for each parent.
  const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SECRET_KEY!, {
    auth: { persistSession: false },
  });
  const ids = students.map((s) => s.id);
  const { data: events, error } = await db.from("attendance_event").select("student_id, kind, method").in("student_id", ids);
  expect(error).toBeNull();
  expect(events!.filter((e) => e.kind === "in")).toHaveLength(100);
  expect(new Set(events!.map((e) => e.student_id)).size, "no student recorded twice").toBe(100);
  expect(events!.every((e) => e.method === "scanner")).toBe(true);
  await expect(async () => {
    const { count } = await db.from("message").select("id", { count: "exact", head: true }).in("student_id", ids)
      .in("kind", ["check_in", "check_in_late"]).is("fallback_of", null);
    expect(count).toBe(100);
  }).toPass({ timeout: 30_000 });
});
