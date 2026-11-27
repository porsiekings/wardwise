// npm run demo:chats            (add -- --online for the online sample Samdeb)
// Step 7: one short invented chat between the sample parent and the sample Mathematics teacher
// (CLAUDE.md rule 6). So the parent may write to her, the teacher also teaches Mathematics in the
// classes of the parent's children. Run after demo:profiles. Safe to run again.
import { createClient } from "@supabase/supabase-js";
import { target } from "./target.mjs";

const { url, secretKey, wantSchool } = await target();
const db = createClient(url, secretKey, { auth: { persistSession: false, autoRefreshToken: false } });

for (const subdomain of ["samdeb", "echelon"].filter(wantSchool)) {
  const { data: school } = await db.rpc("school_public", { p_subdomain: subdomain });
  const schoolId = school?.[0]?.id;
  if (!schoolId) continue;
  const [{ data: teacher }, { data: parents }, { data: maths }] = await Promise.all([
    db.from("school_member").select("user_id, full_name").eq("school_id", schoolId).eq("email", `teacher@${subdomain}.wardwise.test`).maybeSingle(),
    db.from("school_member").select("user_id, guardian_id").eq("school_id", schoolId).eq("role", "parent").not("guardian_id", "is", null),
    db.from("subject").select("id").eq("school_id", schoolId).eq("name", "Mathematics").maybeSingle(),
  ]);
  if (!teacher || !maths) {
    console.log(`Skipped ${subdomain}: run demo:accounts, demo:students and demo:profiles first.`);
    continue;
  }
  // Every sample parent login gets a chat with the teacher, who teaches Mathematics in each class
  // of their children (so the parent may write to her).
  for (const parent of parents ?? []) {
    const { data: links } = await db.from("student_guardian").select("student_id").eq("guardian_id", parent.guardian_id);
    const ids = (links ?? []).map((l) => l.student_id);
    const { data: students } = ids.length ? await db.from("student").select("full_name, class_id").in("id", ids) : { data: [] };
    const kids = (students ?? []).filter((s) => s.class_id);
    if (!kids.length) continue;
    await db.from("teaching").upsert(
      kids.map((k) => ({ school_id: schoolId, teacher_id: teacher.user_id, subject_id: maths.id, class_id: k.class_id })),
      { onConflict: "teacher_id,subject_id,class_id", ignoreDuplicates: true },
    );
    const { data: existing } = await db.from("chat").select("id").eq("guardian_id", parent.guardian_id).eq("staff_id", teacher.user_id).maybeSingle();
    if (existing) {
      console.log(`${subdomain}: a sample chat is already there.`);
      continue;
    }
    const first = kids[0].full_name.split(" ")[0];
    const { data: chat } = await db.from("chat").insert({ school_id: schoolId, guardian_id: parent.guardian_id, staff_id: teacher.user_id }).select("id").single();
    const minutesAgo = (m) => new Date(Date.now() - m * 60_000).toISOString();
    await db.from("chat_message").insert([
      { school_id: schoolId, chat_id: chat.id, sender_id: parent.user_id, body: `Good morning ma. How is ${first} doing in Mathematics this term?`, created_at: minutesAgo(180) },
      { school_id: schoolId, chat_id: chat.id, sender_id: teacher.user_id, body: `Good morning. ${first} is doing well and finished the fractions test early. Please encourage practice on word problems at home.`, created_at: minutesAgo(150) },
      { school_id: schoolId, chat_id: chat.id, sender_id: parent.user_id, body: "Thank you, we will practise together this weekend.", created_at: minutesAgo(140) },
    ]);
    await db.from("chat").update({ last_at: minutesAgo(140) }).eq("id", chat.id);
    console.log(`${subdomain}: a sample chat between ${teacher.full_name} and a sample parent (3 messages, about ${first}).`);
  }
}
