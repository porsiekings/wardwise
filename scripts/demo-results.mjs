// npm run demo:results            (add -- --online for the online sample Samdeb)
// Step 8: invented First term scores for the classes of the sample parents' children
// (CLAUDE.md rule 6), with comments, so the demo shows real-looking results:
//   * every class except one is published;
//   * the youngest child's class is left unpublished, with every score in except the Mathematics
//     exam, so the demo can show a teacher entering it and the proprietor publishing.
// Run after demo:chats. Safe to run again (the sample scores are written afresh).
import { createClient } from "@supabase/supabase-js";
import { target } from "./target.mjs";

const { url, secretKey, wantSchool } = await target();
const db = createClient(url, secretKey, { auth: { persistSession: false, autoRefreshToken: false } });

const JSS = ["Mathematics", "English Language", "Basic Science", "Basic Technology", "Social Studies", "Civic Education", "Computer Studies", "Cultural and Creative Arts", "Business Studies"];
const SS = ["Mathematics", "English Language", "Physics", "Chemistry", "Biology", "Economics", "Government", "Civic Education", "Computer Studies"];

/** The same made-up numbers every run, from a name. */
function seeded(text) {
  let h = 2166136261;
  for (const c of text) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return () => ((h = Math.imul(h ^ (h >>> 15), 2246822507) >>> 0) % 1000) / 1000;
}
const comment = (avg) =>
  avg >= 75 ? "An excellent result. Keep it up." : avg >= 65 ? "A very good result. Well done." : avg >= 50 ? "A good effort. Aim higher next term." : avg >= 40 ? "A fair result. More hard work is needed." : "A weak result. Needs serious effort and support at home.";
const principal = (avg) =>
  avg >= 70 ? "Outstanding. We are proud of you." : avg >= 50 ? "Good work. Keep improving." : avg >= 40 ? "You can do better. Work harder next term." : "Below expectations. The school will support you to improve.";

for (const subdomain of ["samdeb", "echelon"].filter(wantSchool)) {
  const { data: school } = await db.rpc("school_public", { p_subdomain: subdomain });
  const schoolId = school?.[0]?.id;
  if (!schoolId) continue;
  const { data: year } = await db.from("academic_year").select("id").eq("school_id", schoolId).eq("is_current", true).maybeSingle();
  const { data: term } = year ? await db.from("term").select("id").eq("academic_year_id", year.id).eq("number", 1).maybeSingle() : { data: null };
  if (!term) {
    console.log(`Skipped ${subdomain}: no First term set.`);
    continue;
  }
  const { data: subjects } = await db.from("subject").select("id, name").eq("school_id", schoolId);
  const subjectId = Object.fromEntries((subjects ?? []).map((s) => [s.name, s.id]));

  // The classes of the sample parents' children.
  const { data: parents } = await db.from("school_member").select("guardian_id").eq("school_id", schoolId).eq("role", "parent").not("guardian_id", "is", null);
  const { data: links } = await db.from("student_guardian").select("student_id").in("guardian_id", (parents ?? []).map((p) => p.guardian_id));
  const { data: kids } = await db.from("student").select("id, class_id, date_of_birth").in("id", (links ?? []).map((l) => l.student_id));
  const classIds = [...new Set((kids ?? []).map((k) => k.class_id).filter(Boolean))];
  const { data: classes } = await db.from("class").select("id, level, arm").in("id", classIds).order("level");
  if (!classes?.length) {
    console.log(`Skipped ${subdomain}: run demo:students and demo:chats first.`);
    continue;
  }
  // The lowest class stays unpublished for the demo, with the Mathematics exam still to enter.
  const open = classes[0];

  for (const c of classes) {
    const names = c.level.startsWith("jss") ? JSS : SS;
    const { data: pupils } = await db.from("student").select("id, full_name").eq("class_id", c.id).eq("status", "active");
    const rows = [];
    const averages = {};
    for (const p of pupils ?? []) {
      const rand = seeded(`${subdomain}${p.full_name}`);
      const ability = 0.38 + rand() * 0.45;
      let sum = 0;
      for (const name of names) {
        if (!subjectId[name]) continue;
        const r = seeded(`${p.full_name}${name}`);
        const ca = Math.round(Math.min(38, Math.max(8, 40 * (ability + (r() - 0.5) * 0.3))));
        const exam = Math.round(Math.min(57, Math.max(10, 60 * (ability + (r() - 0.5) * 0.35))));
        const skipExam = c.id === open.id && name === "Mathematics";
        rows.push({ school_id: schoolId, term_id: term.id, class_id: c.id, subject_id: subjectId[name], student_id: p.id, ca, exam: skipExam ? null : exam });
        sum += ca + (skipExam ? 0 : exam);
      }
      averages[p.id] = sum / names.length;
    }
    if (rows.length) await db.from("score").upsert(rows, { onConflict: "term_id,subject_id,student_id" });

    if (c.id !== open.id) {
      const notes = (pupils ?? []).map((p) => ({
        school_id: schoolId,
        term_id: term.id,
        student_id: p.id,
        teacher_comment: comment(averages[p.id]),
        recommendation: averages[p.id] >= 65 ? "Keep up the good work." : "Steady progress. Keep working hard.",
        principal_comment: principal(averages[p.id]),
      }));
      if (notes.length) await db.from("result_note").upsert(notes, { onConflict: "term_id,student_id" });
      await db.from("result_release").upsert({ school_id: schoolId, term_id: term.id, class_id: c.id }, { onConflict: "term_id,class_id", ignoreDuplicates: true });
    }
    const label = `${c.level.replace("jss", "JSS ").replace("ss", "SS ").toUpperCase()}${c.arm}`;
    console.log(`${subdomain}: ${label}, ${pupils?.length ?? 0} pupils, ${names.length} subjects: ${c.id === open.id ? "scores in, Mathematics exam still to enter, not published" : "published"}`);
  }
}
