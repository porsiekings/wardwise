// npm run demo:accounts
// Creates invented staff for the demo schools on the LOCAL database (CLAUDE.md rule 6),
// and writes their sign-in details to demo-accounts.local.md, which is never saved to Git.
// Parent and student accounts arrive in Stage 4, linked to student records.
import { randomBytes } from "node:crypto";
import { writeFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";
import { target } from "./target.mjs";

const PEOPLE = [
  { school: "samdeb", role: "proprietor", name: "Adaeze Okafor", login: "proprietor@samdeb.wardwise.test" },
  { school: "samdeb", role: "school_admin", name: "Tunde Bakare", login: "admin@samdeb.wardwise.test" },
  { school: "samdeb", role: "teacher", name: "Funmi Adeyemi", login: "teacher@samdeb.wardwise.test" },
  { school: "samdeb", role: "gate_officer", name: "Musa Ibrahim", login: "+2348000000001" },
  { school: "echelon", role: "proprietor", name: "Chinedu Eze", login: "proprietor@echelon.wardwise.test" },
  { school: "echelon", role: "school_admin", name: "Bisi Alabi", login: "admin@echelon.wardwise.test" },
  { school: "echelon", role: "teacher", name: "Ngozi Obi", login: "teacher@echelon.wardwise.test" },
  { school: "echelon", role: "gate_officer", name: "Yusuf Bello", login: "+2348000000002" },
];

const { online, url, secretKey, notesFile, wantSchool } = await target();
const admin = createClient(url, secretKey, {
  auth: { persistSession: false, autoRefreshToken: false },
});

// Same rules as the app: phone numbers sign in through a private name that can't receive email.
const signInEmail = (login) => (login.startsWith("+") ? `${login.slice(1)}@phone.wardwise.invalid` : login);
const showLogin = (login) =>
  login.startsWith("+") ? `0${login.slice(4, 7)} ${login.slice(7, 10)} ${login.slice(10)}` : login;
// Letters and numbers, no look-alike characters. Longer online, where anyone can try them.
const password = () => {
  const abc = "abcdefghjkmnpqrstuvwxyz23456789";
  const pick = () => abc[randomBytes(1)[0] % abc.length];
  return Array.from({ length: online ? 18 : 12 }, pick).join("") + "7k";
};

async function findUser(email) {
  for (let page = 1; ; page++) {
    const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 200 });
    if (error) throw error;
    const user = data.users.find((u) => u.email === email);
    if (user || data.users.length < 200) return user;
  }
}

const rows = [];
for (const p of PEOPLE.filter((p) => wantSchool(p.school))) {
  const email = signInEmail(p.login);
  const pw = password();
  let user = await findUser(email);
  if (user) {
    await admin.auth.admin.updateUserById(user.id, { password: pw, ban_duration: "none" });
  } else {
    const { data, error } = await admin.auth.admin.createUser({
      email,
      email_confirm: true,
      ...(p.login.startsWith("+") ? { phone: p.login, phone_confirm: true } : {}),
      password: pw,
    });
    if (error) throw error;
    user = data.user;
  }
  const { error } = await admin.rpc("platform_seed_member", {
    p_subdomain: p.school,
    p_user_id: user.id,
    p_full_name: p.name,
    p_email: p.login.startsWith("+") ? null : p.login,
    p_phone: p.login.startsWith("+") ? p.login : null,
    p_role: p.role,
  });
  if (error) {
    console.log(`Skipped ${p.name} (${p.school} ${p.role}): ${error.message}`);
    continue;
  }
  rows.push(`| ${p.school} | ${p.role.replace("_", " ")} | ${p.name} | ${showLogin(p.login)} | \`${pw}\` |`);
}

writeFileSync(
  notesFile,
  [
    online ? "# Demo accounts ONLINE (never saved to Git)" : "# Demo accounts (local only, never saved to Git)",
    "",
    online
      ? "Invented people for the online demo. Run `npm run demo:accounts -- --online` again for fresh passwords."
      : "Invented people for testing. Run `npm run demo:accounts` again for fresh passwords.",
    online
      ? "Sign in at https://samdeb-wardwise.vercel.app/sign-in"
      : "Sign in at http://<school>.localhost:3000/sign-in (use the port `npm run dev` shows).",
    "",
    "| School | Role | Name | Sign in with | Password |",
    "| --- | --- | --- | --- | --- |",
    ...rows,
    "",
  ].join("\n"),
);
console.log(`\n${rows.length} demo accounts ready. Their sign-in details are in ${notesFile}\n`);
