import { randomBytes } from "node:crypto";
import { existsSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";
import { ensureOwner } from "../scripts/owner.mjs";

// Test schools and people, created fresh for every run with random passwords.
// Workers inherit these environment variables.
export const TEST_SCHOOLS = {
  north: { subdomain: "e2e-north", name: "E2E North College", short: "North", brand: "#065F46", tint: "#ECFDF5" },
  south: { subdomain: "e2e-south", name: "E2E South College", short: "South", brand: "#0A3D8F", tint: "#EAF1FC" },
} as const;

export type TestPerson = { name: string; login: string; password: string; school: keyof typeof TEST_SCHOOLS };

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
    people.push({ ...p, password });
  }
  process.env.E2E_PEOPLE = JSON.stringify(people);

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
  process.env.E2E_PARENT = JSON.stringify({
    name: "Setup Mother North",
    login: "0800 000 3001",
    password: parentPassword,
    school: "north",
  });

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
      ].map(
        (p) => school + p,
      ),
      `${school}/people/00000000-0000-0000-0000-000000000000`,
    ];
    for (const page of pages) await fetch(page).catch(() => undefined);
  }
}
