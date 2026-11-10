// npm run demo:students
// Fills the demo schools with an invented school year, classes, students and parents on the
// LOCAL database (CLAUDE.md rule 6): made-up names, clearly fake phone numbers
// (0800 000 1xxx and 2xxx), no photos (initials show instead). Run after demo:accounts.
// Also gives one demo parent and one demo student a login, added to demo-accounts.local.md,
// and makes an ID card for every demo student (Stage 5).
import { randomBytes } from "node:crypto";
import { appendFileSync, existsSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
if (!/^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/.test(url)) {
  console.error("\nDemo students are for the local database only.\n");
  process.exit(1);
}
const db = createClient(url, process.env.SUPABASE_SECRET_KEY, { auth: { persistSession: false, autoRefreshToken: false } });

const SURNAMES = ["Adeyemi", "Okafor", "Bello", "Eze", "Ibrahim", "Olawale", "Nwosu", "Abubakar", "Onyeka", "Adebayo",
  "Okonkwo", "Usman", "Babatunde", "Chukwu", "Salami", "Afolabi", "Danjuma", "Ogunleye", "Uche", "Lawal"];
const GIRLS = ["Tolu", "Ada", "Zainab", "Chioma", "Simi", "Amina", "Ifeoma", "Kemi", "Halima", "Nneka", "Bisola", "Temi"];
const BOYS = ["Femi", "Chidi", "Musa", "Tunde", "Emeka", "Yusuf", "Segun", "Obinna", "Ibrahim", "Kunle", "Uchenna", "Dayo"];
const MOTHERS = ["Funke", "Ngozi", "Aisha", "Grace", "Bukola", "Chiamaka", "Fatima", "Yetunde", "Blessing", "Hauwa"];
const FATHERS = ["Olumide", "Chukwuemeka", "Abdullahi", "Samuel", "Babajide", "Ikenna", "Sani", "Adewale", "Kelechi", "Garba"];
const CLASSES = ["JSS 1A", "JSS 1B", "JSS 2A", "JSS 2B", "JSS 3A", "JSS 3B", "SS 1A", "SS 1B", "SS 2A", "SS 2B", "SS 3A", "SS 3B"];
const LEVEL_AGE = { "JSS 1": 11, "JSS 2": 12, "JSS 3": 13, "SS 1": 14, "SS 2": 15, "SS 3": 16 };

/** About 60 students in families of one to three children; the same seed gives the same school. */
function makeStudents(prefix, phoneBlock, seed) {
  // mulberry32: small, even spread, and the same seed always gives the same school.
  let n = seed >>> 0;
  const rnd = (k) => {
    n = (n + 0x6d2b79f5) >>> 0;
    let t = n;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return Math.floor((((t ^ (t >>> 14)) >>> 0) / 4294967296) * k);
  };
  const pick = (list) => list[rnd(list.length)];
  const rows = [];
  let family = 0;
  while (rows.length < 60) {
    family++;
    const surname = pick(SURNAMES);
    const mother = `${pick(MOTHERS)} ${surname}`;
    const father = `${pick(FATHERS)} ${surname}`;
    const phone = (k) => `0800 000 ${phoneBlock}${String(family * 2 + k).padStart(3, "0")}`;
    const children = 1 + rnd(3);
    for (let c = 0; c < children && rows.length < 60; c++) {
      const girl = rnd(2) === 0;
      const cls = CLASSES[rnd(CLASSES.length)];
      const year = 2026 - LEVEL_AGE[cls.replace(/[AB]$/, "")];
      rows.push({
        admission_no: `${prefix}/${String(rows.length + 1).padStart(4, "0")}`,
        full_name: `${pick(girl ? GIRLS : BOYS)} ${surname}`,
        class: cls,
        gender: girl ? "female" : "male",
        date_of_birth: `${year}-${String(1 + rnd(12)).padStart(2, "0")}-${String(1 + rnd(28)).padStart(2, "0")}`,
        admission_date: "2026-09-07",
        p1_name: mother,
        p1_relationship: "mother",
        p1_phone: phone(0),
        p2_name: rnd(3) === 0 ? "" : father,
        p2_relationship: "father",
        p2_phone: phone(1),
        consent: rnd(5) === 0 ? "no" : "yes",
      });
    }
  }
  return rows.map((r) => (r.p2_name ? r : { ...r, p2_relationship: "", p2_phone: "" }));
}

const SCHOOLS = [
  // Samdeb's times come from the owner: assembly at 7:45 (late after 7:45, 2 November 2026);
  // close at 4:00 pm, and 1:00 pm on Fridays (5 November 2026).
  { subdomain: "samdeb", prefix: "SAM", block: "1", seed: 7, teacher: "teacher@samdeb.wardwise.test", times: ["07:45", "07:45", "16:00", "13:00"] },
  { subdomain: "echelon", prefix: "ECH", block: "2", seed: 11, teacher: "teacher@echelon.wardwise.test", times: ["08:00", "08:15", "15:30"] },
];

const password = () => {
  const abc = "abcdefghjkmnpqrstuvwxyz23456789";
  return Array.from({ length: 12 }, () => abc[randomBytes(1)[0] % abc.length]).join("") + "7k";
};

async function login(email, phone) {
  const pw = password();
  const { data: list } = await db.auth.admin.listUsers({ perPage: 1000 });
  let user = list?.users.find((u) => u.email === email);
  if (user) await db.auth.admin.updateUserById(user.id, { password: pw, ban_duration: "none" });
  else {
    const { data, error } = await db.auth.admin.createUser({
      email,
      email_confirm: true,
      ...(phone ? { phone, phone_confirm: true } : {}),
      password: pw,
    });
    if (error) throw error;
    user = data.user;
  }
  return { id: user.id, pw };
}

const notes = ["", "## Demo parent and student logins (demo:students)", "", "| School | Role | Name | Signs in with | Password |", "| --- | --- | --- | --- | --- |"];
for (const s of SCHOOLS) {
  const rows = makeStudents(s.prefix, s.block, s.seed);
  const { data: added, error } = await db.rpc("platform_seed_students", {
    p_subdomain: s.subdomain,
    p_rows: rows,
    p_teacher_email: s.teacher,
  });
  if (error) {
    console.log(`Skipped ${s.subdomain}: ${error.message}`);
    continue;
  }
  console.log(`${s.subdomain}: ${added} new demo students (60 in all)`);
  // Stage 5: an ID card for every demo student (random codes; nothing printed yet).
  const { data: cards, error: cardError } = await db.rpc("platform_seed_cards", { p_subdomain: s.subdomain });
  console.log(cardError ? `  Cards skipped: ${cardError.message}` : `  ${cards} new ID cards`);
  // Stage 6: school times, only where none are set yet (admins can change them).
  const [start, late, close, closeFriday = null] = s.times;
  const { error: timesError } = await db.rpc("platform_seed_school_times", {
    p_subdomain: s.subdomain, p_start: start, p_late: late, p_close: close, p_close_friday: closeFriday,
  });
  // Stage 8: automatic absence alerts at 9:00 on school days (practice mode: no real phones).
  await db.rpc("platform_seed_absence_auto", { p_subdomain: s.subdomain, p_on: true, p_at: "09:00" });
  console.log(timesError ? `  Times skipped: ${timesError.message}` : `  School times: start ${start}, late after ${late}, close ${close}${closeFriday ? ` (Friday ${closeFriday})` : ""}`);

  // One parent with more than one child, and one student, get a login.
  const { data: school } = await db.rpc("school_public", { p_subdomain: s.subdomain });
  const schoolId = school?.[0]?.id;
  const { data: links } = await db.from("student_guardian").select("guardian_id").eq("school_id", schoolId);
  const counts = {};
  for (const l of links ?? []) counts[l.guardian_id] = (counts[l.guardian_id] ?? 0) + 1;
  const guardianId = Object.keys(counts).find((g) => counts[g] > 1);
  const { data: guardian } = await db.from("guardian").select("id, full_name, phone").eq("id", guardianId).single();
  const { data: student } = await db.from("student").select("id, full_name").eq("school_id", schoolId).eq("admission_no", `${s.prefix}/0001`).single();

  const parent = await login(`${guardian.phone.slice(1)}@phone.wardwise.invalid`, guardian.phone);
  await db.rpc("platform_seed_family_login", {
    p_subdomain: s.subdomain, p_user_id: parent.id, p_role: "parent", p_record_id: guardian.id, p_email: null, p_phone: guardian.phone,
  });
  const studentEmail = `student@${s.subdomain}.wardwise.test`;
  const pupil = await login(studentEmail);
  await db.rpc("platform_seed_family_login", {
    p_subdomain: s.subdomain, p_user_id: pupil.id, p_role: "student", p_record_id: student.id, p_email: studentEmail, p_phone: null,
  });
  const show = (p) => `0${p.slice(4, 7)} ${p.slice(7, 10)} ${p.slice(10)}`;
  notes.push(`| ${s.subdomain} | parent | ${guardian.full_name} | ${show(guardian.phone)} | \`${parent.pw}\` |`);
  notes.push(`| ${s.subdomain} | student | ${student.full_name} | ${studentEmail} | \`${pupil.pw}\` |`);
}

if (existsSync("demo-accounts.local.md")) {
  appendFileSync("demo-accounts.local.md", notes.join("\n") + "\n");
  console.log("Parent and student logins added to demo-accounts.local.md (never saved to Git).");
} else {
  console.log(notes.join("\n"));
}
