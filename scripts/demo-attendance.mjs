// npm run demo:attendance            (add -- --online for the online sample Samdeb)
// Step 11: three weeks (or back to the first real practice scan) of invented past gate scans for the sample school, so Attendance, Reports
// and the home page look like a school in use (owner, 30 November 2026). Past school days only:
// today stays empty for the live scan in the demo. No messages are sent for these days.
// Every name and card is invented sample data (CLAUDE.md rule 6). Safe to run again: a student
// who already has scans on a day is left alone.
import { createClient } from "@supabase/supabase-js";
import { dayScans, pastSchoolDays } from "./attendance-plan.mjs";
import { target } from "./target.mjs";

const { url, secretKey, wantSchool } = await target();
const db = createClient(url, secretKey, { auth: { persistSession: false, autoRefreshToken: false } });

// Samdeb's day (DECISIONS, 2 November 2026): late after 7:45, closes 4:00 pm, 1:00 pm on Friday.
const TIMES = { lateAfter: "07:45", close: "16:00", closeFriday: "13:00" };
const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Lagos" }).format(new Date());

/** Every row, past the 1000-row limit of a single read. */
async function all(query) {
  const rows = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await query().range(from, from + 999);
    if (error) throw new Error(error.message);
    rows.push(...data);
    if (data.length < 1000) return rows;
  }
}

for (const subdomain of ["samdeb", "echelon"].filter(wantSchool)) {
  const { data: school } = await db.rpc("school_public", { p_subdomain: subdomain });
  const schoolId = school?.[0]?.id;
  if (!schoolId) continue;

  const { data: year } = await db.from("academic_year").select("id").eq("school_id", schoolId).eq("is_current", true).maybeSingle();
  const { data: terms } = year ? await db.from("term").select("starts_on, ends_on").eq("academic_year_id", year.id) : { data: [] };
  const { data: holidays } = await db.from("non_school_day").select("day").eq("school_id", schoolId);
  // Three weeks back, or back to the school's first real practice scan if that is earlier, so no
  // school day in between looks like an absence (attendance counts from the first scan).
  const { data: firstScan } = await db.from("attendance_event").select("at").eq("school_id", schoolId).order("at").limit(1).maybeSingle();
  const firstDay = firstScan ? new Date(firstScan.at).toLocaleDateString("en-CA", { timeZone: "Africa/Lagos" }) : today;
  const recent = pastSchoolDays({ today, count: 15, terms: terms ?? [], holidays: (holidays ?? []).map((h) => h.day) });
  const days = pastSchoolDays({ today, count: 200, terms: terms ?? [], holidays: (holidays ?? []).map((h) => h.day) })
    .filter((d) => d >= (recent[0] && recent[0] < firstDay ? recent[0] : firstDay));
  if (!days.length) {
    console.log(`Skipped ${subdomain}: no past school days in this term yet.`);
    continue;
  }

  const students = await all(() => db.from("student").select("id").eq("school_id", schoolId).eq("status", "active").order("id"));
  const cards = await all(() => db.from("card_token").select("id, student_id").eq("school_id", schoolId).eq("status", "active").order("id"));
  const cardOf = new Map(cards.map((c) => [c.student_id, c.id]));
  const withCards = students.filter((s) => cardOf.has(s.id)).map((s) => ({ id: s.id, card_id: cardOf.get(s.id) }));
  const { data: officer } = await db.from("school_member").select("user_id, full_name").eq("school_id", schoolId).eq("role", "gate_officer").limit(1).maybeSingle();

  // Who already has scans on these days (from earlier runs or real practice).
  const seen = new Set(
    (await all(() =>
      db.from("attendance_event").select("student_id, at").eq("school_id", schoolId)
        .gte("at", `${days[0]}T00:00:00+01:00`).lt("at", `${today}T00:00:00+01:00`).order("id"),
    )).map((e) => `${e.student_id}|${new Date(e.at).toLocaleDateString("en-CA", { timeZone: "Africa/Lagos" })}`),
  );

  let added = 0;
  for (const day of days) {
    const rows = dayScans({ day, students: withCards, ...TIMES })
      .filter((e) => !seen.has(`${e.student_id}|${day}`))
      .map((e) => ({
        ...e,
        school_id: schoolId,
        method: "camera",
        gate: "Main gate",
        officer_id: officer?.user_id ?? null,
        officer_name: officer?.full_name ?? "Gate officer",
      }));
    for (let i = 0; i < rows.length; i += 500) {
      const { error } = await db.from("attendance_event").insert(rows.slice(i, i + 500));
      if (error) throw new Error(`${day}: ${error.message}`);
    }
    added += rows.length;
  }
  console.log(`${subdomain}: ${added} invented gate scans on ${days.length} past school days (${days[0]} to ${days[days.length - 1]}), ${withCards.length} students. Today is left empty.`);
}
