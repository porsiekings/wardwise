import { randomBytes } from "node:crypto";
import { existsSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createClient } from "@supabase/supabase-js";
import { ensureOwner } from "../scripts/owner.mjs";
import { qrPixels } from "../src/lib/qr";
import { totp } from "./totp";

/** A one-frame video of a card's QR code, for Chrome's fake camera (--use-file-for-fake-video-capture). */
export const GATE_CAMERA_FILE = join(tmpdir(), "wardwise-gate-camera.y4m");

function qrVideo(token: string) {
  const W = 640;
  const H = 480;
  const { rgba, side } = qrPixels(token, 8);
  const y = Buffer.alloc(W * H, 235);
  const x0 = Math.floor((W - side) / 2);
  const y0 = Math.floor((H - side) / 2);
  for (let r = 0; r < side; r++) {
    for (let c = 0; c < side; c++) {
      if (rgba[(r * side + c) * 4] === 0) y[(y0 + r) * W + x0 + c] = 16;
    }
  }
  const chroma = Buffer.alloc((W / 2) * (H / 2) * 2, 128);
  return Buffer.concat([Buffer.from(`YUV4MPEG2 W${W} H${H} F10:1 Ip A1:1 C420jpeg\nFRAME\n`), y, chroma]);
}

// Test schools and people, created fresh for every run with random passwords.
// Workers inherit these environment variables.
export const TEST_SCHOOLS = {
  north: { subdomain: "e2e-north", name: "E2E North College", short: "North", brand: "#065F46", tint: "#ECFDF5" },
  south: { subdomain: "e2e-south", name: "E2E South College", short: "South", brand: "#0A3D8F", tint: "#EAF1FC" },
} as const;

/** totp: the authenticator secret of proprietors and school admins (two-step, Stage 10). */
export type TestPerson = { name: string; login: string; password: string; school: keyof typeof TEST_SCHOOLS; totp?: string };

const PEOPLE: Omit<TestPerson, "password">[] = [
  { school: "north", name: "Nora Proprietor", login: "proprietor@e2e-north.wardwise.test" },
  { school: "north", name: "Ade Admin", login: "admin@e2e-north.wardwise.test" },
  { school: "north", name: "Tayo Teacher", login: "teacher@e2e-north.wardwise.test" },
  { school: "north", name: "Gift Gate", login: "+2348000000101" },
  { school: "south", name: "Sola Proprietor", login: "proprietor@e2e-south.wardwise.test" },
  { school: "south", name: "Bayo Admin", login: "admin@e2e-south.wardwise.test" },
  { school: "south", name: "Kemi Teacher", login: "teacher@e2e-south.wardwise.test" },
  { school: "south", name: "Uche Gate", login: "+2348000000102" },
];
const ROLE_BY_POSITION = ["proprietor", "school_admin", "teacher", "gate_officer"] as const;

/** Removes a test person's authenticators and sets up a new one; returns its secret. */
export async function freshAuthenticator(
  url: string,
  publishable: string,
  admin: { auth: { admin: { mfa: import("@supabase/supabase-js").GoTrueAdminMFAApi } } },
  userId: string,
  email: string,
  password: string,
) {
  const { data: old } = await admin.auth.admin.mfa.listFactors({ userId });
  for (const f of old?.factors ?? []) await admin.auth.admin.mfa.deleteFactor({ id: f.id, userId });
  const person = createClient(url, publishable, { auth: { persistSession: false } });
  const signedIn = await person.auth.signInWithPassword({ email, password });
  if (signedIn.error) throw signedIn.error;
  const { data, error } = await person.auth.mfa.enroll({ factorType: "totp", friendlyName: "Test phone" });
  if (error) throw error;
  const verified = await person.auth.mfa.challengeAndVerify({ factorId: data.id, code: totp(data.totp.secret) });
  if (verified.error) throw verified.error;
  return data.totp.secret;
}

const newPassword = () => `${randomBytes(12).toString("base64url")}7k`;

export default async function globalSetup() {
  if (existsSync(".env.local")) process.loadEnvFile(".env.local");
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
  const secretKey = process.env.SUPABASE_SECRET_KEY!;

  // The platform owner.
  const ownerEmail = "e2e-owner@wardwise.test";
  const ownerPassword = newPassword();
  await ensureOwner({ url, secretKey, email: ownerEmail, password: ownerPassword, fullName: "Browser test owner" });
  process.env.E2E_OWNER_EMAIL = ownerEmail;
  process.env.E2E_OWNER_PASSWORD = ownerPassword;

  // Two test schools, added the real way: through the owner's console functions.
  const asOwner = createClient(url, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, {
    auth: { persistSession: false },
  });
  const signIn = await asOwner.auth.signInWithPassword({ email: ownerEmail, password: ownerPassword });
  if (signIn.error) throw signIn.error;
  const { data: schools } = await asOwner.rpc("console_list_schools");
  for (const s of Object.values(TEST_SCHOOLS)) {
    if (!(schools as { subdomain: string }[]).some((x) => x.subdomain === s.subdomain)) {
      const { error } = await asOwner.rpc("console_add_school", {
        p_name: s.name,
        p_short_name: s.short,
        p_subdomain: s.subdomain,
        p_brand_color: s.brand,
        p_tint_color: s.tint,
        p_address: null,
      });
      if (error) throw error;
    }
  }

  // Every run starts with the test schools' own names and colours (a test may rename one).
  const { data: listed } = await asOwner.rpc("console_list_schools");
  for (const s of Object.values(TEST_SCHOOLS)) {
    const row = (listed as { id: string; subdomain: string }[]).find((x) => x.subdomain === s.subdomain);
    if (row) {
      const { error } = await asOwner.rpc("console_update_school", {
        p_id: row.id,
        p_name: s.name,
        p_short_name: s.short,
        p_brand_color: s.brand,
        p_tint_color: s.tint,
        p_address: null,
      });
      if (error) throw error;
    }
  }

  // One person per staff role at each test school.
  const admin = createClient(url, secretKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data: list } = await admin.auth.admin.listUsers({ page: 1, perPage: 1000 });
  const people: TestPerson[] = [];
  for (const [i, p] of PEOPLE.entries()) {
    const isPhone = p.login.startsWith("+");
    const email = isPhone ? `${p.login.slice(1)}@phone.wardwise.invalid` : p.login;
    const password = newPassword();
    let user = list.users.find((u) => u.email === email);
    if (user) {
      await admin.auth.admin.updateUserById(user.id, { password, ban_duration: "none" });
    } else {
      const created = await admin.auth.admin.createUser({
        email,
        email_confirm: true,
        ...(isPhone ? { phone: p.login, phone_confirm: true } : {}),
        password,
      });
      if (created.error) throw created.error;
      user = created.data.user!;
    }
    const { error } = await admin.rpc("platform_seed_member", {
      p_subdomain: TEST_SCHOOLS[p.school].subdomain,
      p_user_id: user.id,
      p_full_name: p.name,
      p_email: isPhone ? null : p.login,
      p_phone: isPhone ? p.login : null,
      p_role: ROLE_BY_POSITION[i % 4],
    });
    if (error) throw new Error(`Test person ${p.name}: ${error.message}`);
    // Stage 10: proprietors and school admins sign in with an authenticator code too. Each run
    // gives them a fresh authenticator, set up the real way (enrol, then a first code).
    let secret: string | undefined;
    if (ROLE_BY_POSITION[i % 4] === "proprietor" || ROLE_BY_POSITION[i % 4] === "school_admin") {
      secret = await freshAuthenticator(url, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, admin, user.id, email, password);
    }
    people.push({ ...p, password, ...(secret ? { totp: secret } : {}) });
  }
  process.env.E2E_PEOPLE = JSON.stringify(people);

  // Stage 10: a school admin just for the lost-phone tests (backup codes and resets), so no
  // other test's authenticator changes.
  {
    const email = "backup-admin@e2e-north.wardwise.test";
    const password = newPassword();
    let user = list.users.find((u) => u.email === email);
    if (user) {
      await admin.auth.admin.updateUserById(user.id, { password, ban_duration: "none" });
    } else {
      const created = await admin.auth.admin.createUser({ email, email_confirm: true, password });
      if (created.error) throw created.error;
      user = created.data.user!;
    }
    const { error } = await admin.rpc("platform_seed_member", {
      p_subdomain: TEST_SCHOOLS.north.subdomain,
      p_user_id: user.id,
      p_full_name: "Bimpe Backup",
      p_email: email,
      p_phone: null,
      p_role: "school_admin",
    });
    if (error) throw new Error(`Backup tester: ${error.message}`);
    const secret = await freshAuthenticator(url, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, admin, user.id, email, password);
    process.env.E2E_TWO_STEP = JSON.stringify({ name: "Bimpe Backup", login: email, password, school: "north", totp: secret, id: user.id });
  }

  // Website content for the north test school (text only, no photos), fresh every run.
  const { data: north } = await admin.rpc("school_public", { p_subdomain: TEST_SCHOOLS.north.subdomain });
  const northId = (north as { id: string }[])[0].id;
  const { data: south } = await admin.rpc("school_public", { p_subdomain: TEST_SCHOOLS.south.subdomain });
  const southId = (south as { id: string }[])[0].id;
  const must = (r: { error: unknown }, what: string) => {
    if (r.error) throw new Error(`Test website ${what}: ${JSON.stringify(r.error)}`);
  };
  must(
    await admin.from("website_settings").upsert({
      school_id: northId,
      motto: "Test motto for North",
      welcome: "A test school for the browser tests.",
      address: "1 Test Road, Lagos",
      phone: "+2348000000103",
      email: "office@e2e-north.wardwise.test",
      office_hours: "Monday to Friday, 8:00 am to 4:00 pm",
      prints: [],
      day: [
        { time: "7:30", label: "Arrive", title: "Through the gate", text: "Students tap in at the gate.", path: null },
        { time: "3:30", label: "Home", title: "Off home", text: "Students tap out at home time.", path: null },
      ],
      houses: [
        { name: "Green House", value: "Growth", colour: "brand", points: 10 },
        { name: "Gold House", value: "Courage", colour: "gold", points: 12 },
      ],
      life: [{ tab: "Academics", title: "Strong foundations", text: "Careful teaching every day.", facts: ["Small classes"], path: null }],
      quotes: [{ text: "A test quote from a parent of a student.", who: "Test parent" }],
    }),
    "details",
  );
  must(
    await admin.from("website_page").upsert([
      { school_id: northId, page: "about", body: "North began as a test school.\n\n## Our values\n- Kindness\n- Effort" },
      { school_id: northId, page: "admissions", body: "## How to apply\n1. Get a form\n2. Return it" },
    ]),
    "pages",
  );
  must(await admin.from("news_post").delete().in("school_id", [northId, southId]).like("title", "Setup:%"), "old news");
  must(
    await admin.from("news_post").insert([
      {
        school_id: northId,
        title: "Setup: welcome back",
        body: "Lessons start at 8:00 am.",
        status: "published",
        published_at: new Date().toISOString(),
      },
      // Published news from another school: North's editor must never list it.
      {
        school_id: southId,
        title: "Setup: South open day",
        body: "Visit us on Saturday.",
        status: "published",
        published_at: new Date().toISOString(),
      },
    ]),
    "news",
  );

  // Stage 4: North's school year, classes (Tayo Teacher leads JSS 1A), three students and a
  // parent with a login. Two of the students are siblings with the same mother.
  const { error: seeded } = await admin.rpc("platform_seed_students", {
    p_subdomain: TEST_SCHOOLS.north.subdomain,
    p_teacher_email: "teacher@e2e-north.wardwise.test",
    p_rows: [
      { admission_no: "NOR/0001", full_name: "Setup Tolu North", class: "JSS 1A", gender: "female",
        p1_name: "Setup Mother North", p1_relationship: "mother", p1_phone: "0800 000 3001", consent: "yes" },
      { admission_no: "NOR/0002", full_name: "Setup Femi North", class: "JSS 2A", gender: "male",
        p1_name: "Setup Mother North", p1_relationship: "mother", p1_phone: "0800 000 3001", consent: "yes" },
      { admission_no: "NOR/0003", full_name: "Setup Chidi North", class: "JSS 1B", gender: "male",
        p1_name: "Setup Father Other", p1_relationship: "father", p1_phone: "0800 000 3002" },
    ],
  });
  if (seeded) throw new Error(`Test students: ${seeded.message}`);
  // Stage 5: a working ID card for every North student who has none.
  const { error: carded } = await admin.rpc("platform_seed_cards", { p_subdomain: TEST_SCHOOLS.north.subdomain });
  if (carded) throw new Error(`Test cards: ${carded.message}`);
  // Tests may change a student's status or details; put the setup students back each run.
  must(
    await admin.from("student").update({ status: "active" }).eq("school_id", northId).like("admission_no", "NOR/%"),
    "students reset",
  );
  const { data: mother } = await admin.from("guardian").select("id").eq("school_id", northId).eq("phone", "+2348000003001").single();
  const parentPhone = "+2348000003001";
  const parentPassword = newPassword();
  let parentUser = list.users.find((u) => u.email === `${parentPhone.slice(1)}@phone.wardwise.invalid`);
  if (parentUser) {
    await admin.auth.admin.updateUserById(parentUser.id, { password: parentPassword, ban_duration: "none" });
  } else {
    const created = await admin.auth.admin.createUser({
      email: `${parentPhone.slice(1)}@phone.wardwise.invalid`,
      email_confirm: true,
      phone: parentPhone,
      phone_confirm: true,
      password: parentPassword,
    });
    if (created.error) throw created.error;
    parentUser = created.data.user!;
  }
  const { error: linked } = await admin.rpc("platform_seed_family_login", {
    p_subdomain: TEST_SCHOOLS.north.subdomain,
    p_user_id: parentUser.id,
    p_role: "parent",
    p_record_id: mother!.id,
    p_email: null,
    p_phone: parentPhone,
  });
  if (linked) throw new Error(`Test parent login: ${linked.message}`);
  // Stage 10c-4: each run starts with no phones that have alerts turned on.
  must(await admin.from("push_device").delete().in("school_id", [northId, southId]), "old push phones");
  // Step 7: each run starts with no chats (their messages go with them).
  must(await admin.from("chat").delete().in("school_id", [northId, southId]), "old chats");
  // Step 8: Tayo Teacher teaches Mathematics in JSS 1A, and each run starts with no scores,
  // comments or published results.
  for (const table of ["result_release", "result_note", "score", "photo_request"]) {
    must(await admin.from(table).delete().in("school_id", [northId, southId]), `old ${table}`);
  }
  {
    let { data: maths } = await admin.from("subject").select("id").eq("school_id", northId).eq("name", "Mathematics").maybeSingle();
    if (!maths) ({ data: maths } = await admin.from("subject").insert({ school_id: northId, name: "Mathematics" }).select("id").single());
    const { data: tayo } = await admin.from("school_member").select("user_id").eq("school_id", northId).eq("email", "teacher@e2e-north.wardwise.test").single();
    const { data: jss1a } = await admin.from("class").select("id, academic_year!inner(is_current)").eq("school_id", northId).eq("level", "jss1").eq("arm", "A").eq("academic_year.is_current", true).single();
    if (maths && tayo && jss1a) {
      await admin.from("teaching").upsert(
        { school_id: northId, teacher_id: tayo.user_id, subject_id: maths.id, class_id: jss1a.id },
        { onConflict: "teacher_id,subject_id,class_id", ignoreDuplicates: true },
      );
    }
  }
  const { data: tolu } = await admin.from("student").select("id").eq("school_id", northId).eq("admission_no", "NOR/0001").single();
  process.env.E2E_PARENT = JSON.stringify({
    childId: (tolu as { id: string } | null)?.id,
    name: "Setup Mother North",
    login: "0800 000 3001",
    password: parentPassword,
    school: "north",
  });

  // Stage 6: the gate. Gate records are never deleted, so each run gets fresh students.
  // Times: every check-in is late and every check-out is early (before 23:59), and the
  // repeat-scan window is 5 seconds so tests needn't wait 30.
  must(
    await admin.rpc("platform_seed_school_times", {
      p_subdomain: TEST_SCHOOLS.north.subdomain,
      p_start: "00:00",
      p_late: "00:01",
      p_close: "23:59",
      p_duplicate_seconds: 5,
      p_overwrite: true,
    }),
    "school times",
  );
  const run = Date.now().toString(36).toUpperCase();
  // Stage 7 adds Message (a parent with consent), Fallback (a parent whose practice WhatsApp
  // always fails: a number ending in 99) and Absent (never scanned, for absence alerts).
  // Stage 9 adds Twofail (a parent whose practice WhatsApp and SMS both fail: ending 98) and
  // Familyday (scanned in, for the parent's home).
  const GATE_KEYS = ["inout", "blocked", "manual", "camera", "mistake", "lanes", "early", "message", "fallback", "absent", "twofail", "familyday"] as const;
  const gateNames = GATE_KEYS.map((k) => `Gate ${k[0].toUpperCase()}${k.slice(1)} ${run}`);
  const { error: gateSeeded } = await admin.rpc("platform_seed_students", {
    p_subdomain: TEST_SCHOOLS.north.subdomain,
    p_teacher_email: "teacher@e2e-north.wardwise.test",
    p_rows: gateNames.map((full_name, i) => ({
      admission_no: `GT/${run}-${i + 1}`,
      full_name,
      class: "JSS 2A",
      ...(GATE_KEYS[i] === "fallback"
        ? { p1_name: "Setup Father Fallback", p1_relationship: "father", p1_phone: "0800 000 0099", consent: "yes" }
        : GATE_KEYS[i] === "twofail"
          ? { p1_name: "Setup Father Twofail", p1_relationship: "father", p1_phone: "0800 000 0098", consent: "yes" }
          : { p1_name: "Setup Mother North", p1_relationship: "mother", p1_phone: "0800 000 3001", consent: "yes" }),
    })),
  });
  if (gateSeeded) throw new Error(`Gate students: ${gateSeeded.message}`);
  // Stage 10: 100 students for the morning-rush queue test (PRD section 18), in SS 3B so no
  // other test's class or parent search sees them. One parent with consent, so each scan
  // queues a practice message, as a real morning would.
  const QUEUE_SIZE = 100;
  const queueNames = Array.from({ length: QUEUE_SIZE }, (_, i) => `Queue ${String(i + 1).padStart(3, "0")} ${run}`);
  const { error: queueSeeded } = await admin.rpc("platform_seed_students", {
    p_subdomain: TEST_SCHOOLS.north.subdomain,
    p_teacher_email: "teacher@e2e-north.wardwise.test",
    p_rows: queueNames.map((full_name, i) => ({
      admission_no: `QU/${run}-${i + 1}`,
      full_name,
      class: "SS 3B",
      p1_name: "Setup Parent Queue",
      p1_relationship: "mother",
      p1_phone: "0800 000 4001",
      consent: "yes",
    })),
  });
  if (queueSeeded) throw new Error(`Queue students: ${queueSeeded.message}`);
  // A student at South with a real card: North's gate must treat it as unknown.
  const { error: southSeeded } = await admin.rpc("platform_seed_students", {
    p_subdomain: TEST_SCHOOLS.south.subdomain,
    p_teacher_email: "teacher@e2e-south.wardwise.test",
    p_rows: [
      { admission_no: "SOU/0001", full_name: "Setup Pupil South", class: "JSS 1A",
        p1_name: "Setup Parent South", p1_relationship: "father", p1_phone: "0800 000 3009" },
    ],
  });
  if (southSeeded) throw new Error(`South student: ${southSeeded.message}`);
  for (const s of [TEST_SCHOOLS.north, TEST_SCHOOLS.south]) {
    const { error } = await admin.rpc("platform_seed_cards", { p_subdomain: s.subdomain });
    if (error) throw new Error(`Gate cards: ${error.message}`);
  }
  const { data: gateStudents } = await admin
    .from("student")
    .select("id, full_name")
    .eq("school_id", northId)
    .like("admission_no", `GT/${run}-%`);
  const { data: gateCards } = await admin
    .from("card_token")
    .select("id, token, student_id")
    .eq("status", "active")
    .in("student_id", (gateStudents ?? []).map((g) => g.id));
  const byName = Object.fromEntries(
    (gateStudents ?? []).map((g) => {
      const card = (gateCards ?? []).find((c) => c.student_id === g.id)!;
      return [g.full_name, { id: g.id, name: g.full_name, token: card.token, cardId: card.id }];
    }),
  );
  const blocked = byName[gateNames[1]];
  must(
    await admin.from("card_token").update({ status: "blocked", blocked_at: new Date().toISOString(), blocked_reason: "lost" }).eq("id", blocked.cardId),
    "blocked card",
  );
  const { data: southCard } = await admin.from("card_token").select("token").eq("school_id", southId).eq("status", "active").limit(1).single();
  // The camera test points Chrome's fake camera at a picture of the camera student's card.
  writeFileSync(GATE_CAMERA_FILE, qrVideo(byName[gateNames[3]].token));
  process.env.E2E_GATE = JSON.stringify({
    students: Object.fromEntries(GATE_KEYS.map((k, i) => [k, byName[gateNames[i]]])),
    otherSchoolToken: southCard!.token,
  });
  const { data: queueStudents } = await admin
    .from("student")
    .select("id, full_name")
    .eq("school_id", northId)
    .like("admission_no", `QU/${run}-%`);
  const { data: queueCards } = await admin
    .from("card_token")
    .select("token, student_id")
    .eq("status", "active")
    .in("student_id", (queueStudents ?? []).map((q) => q.id));
  const queue = queueNames.map((name) => {
    const s = (queueStudents ?? []).find((q) => q.full_name === name)!;
    return { id: s.id, name, token: (queueCards ?? []).find((c) => c.student_id === s.id)!.token };
  });
  process.env.E2E_QUEUE = JSON.stringify(queue);

  // Stage 7: North uses Wardwise's own message wording at the start of every run.
  must(await admin.from("message_template").delete().eq("school_id", northId), "message wording");
  // Stage 7: a phone-number account just for the SMS password reset test, so no other test's
  // password changes. Old codes are cleared, so the 3-an-hour limit never trips a rerun.
  const resetPhone = "+2348000000107";
  const resetPassword = newPassword();
  let resetUser = list.users.find((u) => u.email === `${resetPhone.slice(1)}@phone.wardwise.invalid`);
  if (resetUser) {
    await admin.auth.admin.updateUserById(resetUser.id, { password: resetPassword, ban_duration: "none" });
  } else {
    const created = await admin.auth.admin.createUser({
      email: `${resetPhone.slice(1)}@phone.wardwise.invalid`,
      email_confirm: true,
      phone: resetPhone,
      phone_confirm: true,
      password: resetPassword,
    });
    if (created.error) throw created.error;
    resetUser = created.data.user!;
  }
  const { error: resetSeeded } = await admin.rpc("platform_seed_member", {
    p_subdomain: TEST_SCHOOLS.north.subdomain,
    p_user_id: resetUser.id,
    p_full_name: "Rita Reset",
    p_email: null,
    p_phone: resetPhone,
    p_role: "gate_officer",
  });
  if (resetSeeded) throw new Error(`Reset tester: ${resetSeeded.message}`);
  must(await admin.from("password_reset_code").delete().eq("user_id", resetUser.id), "old reset codes");
  process.env.E2E_RESET = JSON.stringify({ name: "Rita Reset", login: "0800 000 0107", password: resetPassword, school: "north" });

  // The dev server builds each page the first time it is opened, which can take
  // 20 seconds on a busy laptop. Open every page once now, so tests measure the app,
  // not the build. (CI tests the production build, where pages are ready in advance.)
  if (!process.env.CI) {
    const school = "http://e2e-north.localhost:3100";
    const pages = [
      "http://localhost:3100/",
      "http://samdeb.localhost:3100/",
      "http://console.localhost:3100/sign-in",
      "http://console.localhost:3100/",
      "http://console.localhost:3100/schools/new",
      "http://console.localhost:3100/schools/00000000-0000-0000-0000-000000000000",
      "http://console.localhost:3100/log",
      ...[
        "/sign-in", "/forgot-password", "/change-password", "/home", "/people", "/people/new", "/audit",
        "/about", "/admissions", "/news", "/gallery", "/contact",
        "/website", "/website/details", "/website/section/houses", "/website/pages/about",
        "/website/news", "/website/news/new", "/website/gallery",
        "/students", "/students/new", "/students/import", "/classes", "/my-class", "/cards",
        "/gate", "/today", "/settings/times", "/messages", "/settings/messages", "/reports", "/settings/calendar", "/settings",
      ].map(
        (p) => school + p,
      ),
      `${school}/people/00000000-0000-0000-0000-000000000000`,
    ];
    for (const page of pages) await fetch(page).catch(() => undefined);
  }
}
