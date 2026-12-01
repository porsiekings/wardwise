// npm run demo:reset            (add -- --online for the online sample Samdeb)
// Step 11: puts the sample school back to the start of the demo story, after a rehearsal
// (owner, 30 November 2026). Invented sample data only (CLAUDE.md rule 6).
//
//   * The class kept for the live "results" moment is unpublished again, with its Mathematics
//     exam scores and its comments empty, ready for the teacher to enter.
//   * The sample chat between each sample parent and the sample teacher starts afresh.
//   * Photos sent by the sample parents and not yet approved are removed.
//
// Gate scans and sent messages are never deleted (they are the school's records), so rehearse at
// least a day before the demo: that day's practice scans simply become "yesterday".
import { createClient } from "@supabase/supabase-js";
import { addSampleChats } from "./sample-chats.mjs";
import { target } from "./target.mjs";

const { url, secretKey, wantSchool } = await target();
const db = createClient(url, secretKey, { auth: { persistSession: false, autoRefreshToken: false } });

for (const subdomain of ["samdeb", "echelon"].filter(wantSchool)) {
  const { data: school } = await db.rpc("school_public", { p_subdomain: subdomain });
  const schoolId = school?.[0]?.id;
  if (!schoolId) continue;

  // The sample parents and their children (the same ones demo:results uses).
  const { data: parents } = await db.from("school_member").select("guardian_id").eq("school_id", schoolId).eq("role", "parent").not("guardian_id", "is", null);
  const guardianIds = (parents ?? []).map((p) => p.guardian_id);
  const { data: links } = guardianIds.length ? await db.from("student_guardian").select("student_id").in("guardian_id", guardianIds) : { data: [] };
  const childIds = (links ?? []).map((l) => l.student_id);
  const { data: kids } = childIds.length ? await db.from("student").select("class_id").in("id", childIds) : { data: [] };
  const classIds = [...new Set((kids ?? []).map((k) => k.class_id).filter(Boolean))];
  const { data: classes } = classIds.length ? await db.from("class").select("id, level, arm").in("id", classIds).order("level") : { data: [] };
  if (!classes?.length) {
    console.log(`Skipped ${subdomain}: no sample families (run demo:students first).`);
    continue;
  }

  // ---------- Results: the open class waits for its Mathematics exam again ----------
  const open = classes[0];
  const label = `${open.level.replace("jss", "JSS ").replace("ss", "SS ").toUpperCase()}${open.arm}`;
  const { data: year } = await db.from("academic_year").select("id").eq("school_id", schoolId).eq("is_current", true).maybeSingle();
  const { data: term } = year ? await db.from("term").select("id").eq("academic_year_id", year.id).eq("number", 1).maybeSingle() : { data: null };
  const { data: maths } = await db.from("subject").select("id").eq("school_id", schoolId).eq("name", "Mathematics").maybeSingle();
  if (term && maths) {
    const { data: pupils } = await db.from("student").select("id").eq("class_id", open.id);
    const pupilIds = (pupils ?? []).map((p) => p.id);
    await db.from("result_release").delete().eq("term_id", term.id).eq("class_id", open.id);
    if (pupilIds.length) {
      await db.from("result_note").delete().eq("term_id", term.id).in("student_id", pupilIds);
      await db.from("score").update({ exam: null }).eq("term_id", term.id).eq("subject_id", maths.id).in("student_id", pupilIds);
    }
    console.log(`${subdomain}: ${label} is unpublished again, waiting for the Mathematics exam scores.`);
  } else {
    console.log(`${subdomain}: no sample results to reset (run demo:results first).`);
  }

  // ---------- The sample chat starts afresh ----------
  const { data: teacher } = await db.from("school_member").select("user_id").eq("school_id", schoolId).eq("email", `teacher@${subdomain}.wardwise.test`).maybeSingle();
  if (teacher && guardianIds.length) {
    await db.from("chat").delete().eq("school_id", schoolId).eq("staff_id", teacher.user_id).in("guardian_id", guardianIds);
    await addSampleChats(db, subdomain);
  }

  // ---------- Photos sent in rehearsal and not approved ----------
  const { data: requests } = await db.from("photo_request").select("id, path").eq("school_id", schoolId).in("guardian_id", guardianIds.length ? guardianIds : ["00000000-0000-0000-0000-000000000000"]).neq("status", "approved");
  if (requests?.length) {
    await db.storage.from("student-photos").remove(requests.map((r) => r.path));
    await db.from("photo_request").delete().in("id", requests.map((r) => r.id));
  }
  console.log(`${subdomain}: ${requests?.length ?? 0} unapproved sample photo${requests?.length === 1 ? "" : "s"} removed.`);
  console.log(`${subdomain}: ready. Check Settings → ID card design still shows the design you want.`);
}
