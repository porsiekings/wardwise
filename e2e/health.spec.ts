// Stage 10: the health check for uptime monitoring says only whether the database answers.
import { expect, test } from "@playwright/test";

test("the health check answers OK, is never cached, and says nothing about any school", async ({ request }) => {
  const res = await request.get("http://localhost:3100/api/health");
  expect(res.status()).toBe(200);
  expect(res.headers()["cache-control"]).toContain("no-store");
  const body = await res.json();
  expect(Object.keys(body).sort()).toEqual(["database", "ms", "ok"]);
  expect(body).toMatchObject({ ok: true, database: "ok" });
});
