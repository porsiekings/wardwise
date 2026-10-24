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
      ...["/sign-in", "/forgot-password", "/change-password", "/home", "/people", "/people/new", "/audit"].map(
        (p) => school + p,
      ),
      `${school}/people/00000000-0000-0000-0000-000000000000`,
    ];
    for (const page of pages) await fetch(page).catch(() => undefined);
  }
}
