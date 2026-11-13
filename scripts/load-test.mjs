// Morning-rush load test (PRD section 18: "load test simulating the morning rush").
//
// A practice school of 1,000 students with 3 gates. Each gate is a signed-in gate officer
// scanning its share of the queue one card after another, as fast as the database answers,
// all three at the same time. Every scan also queues a practice parent message. It reports
// how long scans took and checks that every student was recorded exactly once.
//
// Run by hand:  npm run test:load
// It uses only its own practice school ("load-test") and refuses to run against anything
// but this laptop's database unless LOAD_TEST_ALLOW_REMOTE=1 is set (for the online demo).
import { randomBytes } from "node:crypto";
import { createClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const secretKey = process.env.SUPABASE_SECRET_KEY;
const publishable = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
if (!url || !secretKey || !publishable) throw new Error("Missing Supabase settings in .env.local.");
if (!/^http:\/\/(127\.0\.0\.1|localhost)[:/]/.test(url) && process.env.LOAD_TEST_ALLOW_REMOTE !== "1") {
  throw new Error(`Refusing to load-test ${url}. Set LOAD_TEST_ALLOW_REMOTE=1 for the online demo.`);
}

const STUDENTS = Number(process.env.LOAD_TEST_STUDENTS ?? 1000);
const GATES = Number(process.env.LOAD_TEST_GATES ?? 3);
const SUB = "load-test";
const admin = createClient(url, secretKey, { auth: { persistSession: false, autoRefreshToken: false } });
const must = (r, what) => {
  if (r.error) throw new Error(`${what}: ${r.error.message}`);
  return r.data;
};

// 1. The practice school, through the owner console's own function.
const schoolIdOf = async () => (await admin.rpc("school_public", { p_subdomain: SUB })).data?.[0]?.id;
let schoolId = await schoolIdOf();
if (!schoolId) {
  const { ensureOwner } = await import("./owner.mjs");
  const email = "load-test-owner@wardwise.test";
  const password = `${randomBytes(12).toString("base64url")}7k`;
  await ensureOwner({ url, secretKey, email, password, fullName: "Load test owner" });
  const owner = createClient(url, publishable, { auth: { persistSession: false } });
  must(await owner.auth.signInWithPassword({ email, password }), "owner sign-in");
  must(
    await owner.rpc("console_add_school", {
      p_name: "Load Test College", p_short_name: "Load Test", p_subdomain: SUB,
      p_brand_color: "#5B21B6", p_tint_color: "#F5F3FF", p_address: null,
    }),
    "add school",
  );
  schoolId = await schoolIdOf();
}
must(
  await admin.rpc("platform_seed_school_times", {
    p_subdomain: SUB, p_start: "00:00", p_late: "07:45", p_close: "23:59", p_duplicate_seconds: 60, p_overwrite: true,
  }),
  "school times",
);

// 2. A fresh queue of students with cards and one parent each (fake 0800 001 numbers, with
// consent). Gate records and messages can never be deleted, so each run adds its own batch.
const run = Date.now().toString(36).toUpperCase();
const levels = ["JSS 1", "JSS 2", "JSS 3", "SS 1", "SS 2", "SS 3"];
const rows = Array.from({ length: STUDENTS }, (_, i) => ({
  admission_no: `LT/${run}-${i + 1}`,
  full_name: `Load Student ${run} ${String(i + 1).padStart(4, "0")}`,
  class: `${levels[i % 6]}${i % 12 < 6 ? "A" : "B"}`,
  p1_name: `Load Parent ${String(i + 1).padStart(4, "0")}`,
  p1_relationship: "mother",
  p1_phone: `0800 001 ${String(i + 1).padStart(4, "0")}`,
  consent: "yes",
}));
for (let i = 0; i < rows.length; i += 200) {
  must(await admin.rpc("platform_seed_students", { p_subdomain: SUB, p_rows: rows.slice(i, i + 200), p_teacher_email: "" }), "students");
}
must(await admin.rpc("platform_seed_cards", { p_subdomain: SUB }), "cards");
const tokens = [];
for (let from = 0; tokens.length < STUDENTS; from += 1000) {
  const page = must(
    await admin.from("card_token").select("token, student!inner(admission_no)").eq("school_id", schoolId).eq("status", "active")
      .like("student.admission_no", `LT/${run}-%`).range(from, from + 999),
    "cards",
  );
  tokens.push(...page.map((c) => c.token));
  if (page.length < 1000) break;
}
if (tokens.length < STUDENTS) throw new Error(`Only ${tokens.length} cards.`);
const since = new Date(Date.now() - 1000).toISOString();

// 4. One signed-in gate officer per gate.
const { data: users } = await admin.auth.admin.listUsers({ page: 1, perPage: 1000 });
const gates = [];
for (let g = 1; g <= GATES; g++) {
  const email = `gate${g}@load-test.wardwise.test`;
  const password = `${randomBytes(12).toString("base64url")}7k`;
  let user = users.users.find((u) => u.email === email);
  if (user) must(await admin.auth.admin.updateUserById(user.id, { password }), "gate officer");
  else user = must(await admin.auth.admin.createUser({ email, password, email_confirm: true }), "gate officer").user;
  must(
    await admin.rpc("platform_seed_member", {
      p_subdomain: SUB, p_user_id: user.id, p_full_name: `Load Gate ${g}`, p_email: email, p_phone: null, p_role: "gate_officer",
    }),
    "gate member",
  );
  const client = createClient(url, publishable, { auth: { persistSession: false } });
  must(await client.auth.signInWithPassword({ email, password }), "gate sign-in");
  gates.push(client);
}

// 5. The rush: every gate scans its share of the queue at the same time.
console.log(`Morning rush: ${STUDENTS} students, ${GATES} gates scanning at once...`);
const times = [];
const failures = [];
const started = performance.now();
await Promise.all(
  gates.map(async (client, g) => {
    for (let i = g; i < tokens.length; i += GATES) {
      const t0 = performance.now();
      const { data, error } = await client.rpc("gate_scan", { p_code: tokens[i], p_method: "scanner", p_gate: `Gate ${g + 1}` });
      times.push(performance.now() - t0);
      const state = data?.result?.state ?? data?.state;
      if (error || state !== "checked_in") failures.push(error?.message ?? state ?? JSON.stringify(data));
    }
  }),
);
const total = (performance.now() - started) / 1000;

// 6. The records: one arrival per student, and the parents' messages waiting to send.
const { count: events } = await admin.from("attendance_event").select("id, student!inner(admission_no)", { count: "exact", head: true })
  .eq("school_id", schoolId).like("student.admission_no", `LT/${run}-%`);
const { count: queued } = await admin.from("message").select("id", { count: "exact", head: true })
  .eq("school_id", schoolId).gte("created_at", since).is("fallback_of", null);
const sorted = times.sort((a, b) => a - b);
const pct = (p) => Math.round(sorted[Math.min(sorted.length - 1, Math.floor((sorted.length * p) / 100))]);
console.log(`Done in ${total.toFixed(1)} s (${Math.round(STUDENTS / total)} scans a second across ${GATES} gates).`);
console.log(`Scan time: typical ${pct(50)} ms, 95 in 100 under ${pct(95)} ms, slowest ${pct(100)} ms.`);
console.log(`Recorded ${events} arrivals for ${STUDENTS} students; ${queued} parent messages queued.`);
const ok = failures.length === 0 && events === STUDENTS && pct(100) < 2000;
if (failures.length) console.log(`Problems (${failures.length}): ${[...new Set(failures)].slice(0, 5).join("; ")}`);
console.log(ok ? "PASSED: every scan recorded once, each under 2 seconds." : "FAILED.");
process.exit(ok ? 0 : 1);
