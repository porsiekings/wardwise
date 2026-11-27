// npm run demo:profiles            (add -- --online for the online sample Samdeb)
// Step 6: gives the sample schools their subject list, gives the sample teacher a few subjects,
// and adds one invented certificate with a placeholder document clearly marked SAMPLE
// (CLAUDE.md rule 6: no real certificates). Run after demo:students. Safe to run again.
import { randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { target } from "./target.mjs";

const { url, secretKey, wantSchool } = await target();
const db = createClient(url, secretKey, { auth: { persistSession: false, autoRefreshToken: false } });

const SUBJECTS = [
  "Mathematics", "English Language", "Basic Science", "Basic Technology", "Social Studies", "Civic Education",
  "Christian Religious Studies", "Islamic Religious Studies", "Yoruba", "Igbo", "Hausa", "French", "Business Studies",
  "Computer Studies", "Cultural and Creative Arts", "Physical and Health Education", "Home Economics",
  "Agricultural Science", "Physics", "Chemistry", "Biology", "Further Mathematics", "Economics", "Government",
  "Literature in English", "Geography", "Commerce", "Financial Accounting",
];
// What the sample teacher teaches, by class label.
const TEACHES = { Mathematics: ["JSS 1A", "JSS 1B", "JSS 2A"], "Basic Science": ["JSS 1A"] };

/** A one-page PDF that says plainly it is not a real certificate. */
function samplePdf(name) {
  const text = `SAMPLE ONLY - not a real certificate. Invented for the Wardwise demo: ${name}.`.replace(/[()\\]/g, "");
  const stream = `BT /F1 14 Tf 60 760 Td (${text}) Tj ET`;
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>",
    `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`,
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
  ];
  let pdf = "%PDF-1.4\n";
  const offsets = [];
  objects.forEach((o, i) => {
    offsets.push(pdf.length);
    pdf += `${i + 1} 0 obj\n${o}\nendobj\n`;
  });
  const xref = pdf.length;
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${offsets.map((o) => `${String(o).padStart(10, "0")} 00000 n \n`).join("")}`;
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return Buffer.from(pdf, "latin1");
}

const label = (level, arm) => `${level.replace(/^jss/, "JSS ").replace(/^ss/, "SS ")}${arm.length === 1 ? arm : ` ${arm}`}`;

for (const subdomain of ["samdeb", "echelon"].filter(wantSchool)) {
  const { data: school } = await db.rpc("school_public", { p_subdomain: subdomain });
  const schoolId = school?.[0]?.id;
  if (!schoolId) {
    console.log(`Skipped ${subdomain}: no such school here.`);
    continue;
  }
  // The subject list (only names not there yet).
  const { data: have } = await db.from("subject").select("id, name").eq("school_id", schoolId);
  const known = new Set((have ?? []).map((s) => s.name.toLowerCase()));
  const missing = SUBJECTS.filter((s) => !known.has(s.toLowerCase())).map((name) => ({ school_id: schoolId, name }));
  if (missing.length) await db.from("subject").insert(missing);
  const { data: subjects } = await db.from("subject").select("id, name").eq("school_id", schoolId);
  const subjectId = Object.fromEntries((subjects ?? []).map((s) => [s.name, s.id]));
  console.log(`${subdomain}: ${missing.length} subjects added (${subjects?.length ?? 0} in all)`);

  const { data: teacher } = await db
    .from("school_member")
    .select("user_id, full_name")
    .eq("school_id", schoolId)
    .eq("email", `teacher@${subdomain}.wardwise.test`)
    .maybeSingle();
  if (!teacher) {
    console.log("  No sample teacher yet: run demo:accounts first.");
    continue;
  }
  const { data: year } = await db.from("academic_year").select("id").eq("school_id", schoolId).eq("is_current", true).maybeSingle();
  const { data: classes } = year ? await db.from("class").select("id, level, arm").eq("academic_year_id", year.id) : { data: [] };
  const classId = Object.fromEntries((classes ?? []).map((c) => [label(c.level, c.arm), c.id]));
  const teaching = Object.entries(TEACHES).flatMap(([subject, list]) =>
    list.filter((c) => classId[c] && subjectId[subject]).map((c) => ({
      school_id: schoolId, teacher_id: teacher.user_id, subject_id: subjectId[subject], class_id: classId[c],
    })),
  );
  if (teaching.length) await db.from("teaching").upsert(teaching, { onConflict: "teacher_id,subject_id,class_id", ignoreDuplicates: true });
  console.log(`  ${teacher.full_name} teaches ${Object.entries(TEACHES).map(([s, c]) => `${s} (${c.join(", ")})`).join(" and ")}`);

  // One invented certificate, with a placeholder PDF marked SAMPLE.
  const { count } = await db.from("staff_record").select("id", { count: "exact", head: true }).eq("user_id", teacher.user_id);
  if (!count) {
    const path = `${schoolId}/${teacher.user_id}/${randomUUID()}.pdf`;
    const { error: upload } = await db.storage.from("staff-records").upload(path, samplePdf(teacher.full_name), { contentType: "application/pdf" });
    await db.from("staff_record").insert({
      school_id: schoolId, user_id: teacher.user_id, kind: "degree", title: "B.Ed. Mathematics (sample)",
      institution: "Sample University", year: 2014, file_path: upload ? null : path,
    });
    console.log("  One sample certificate added (placeholder PDF marked SAMPLE).");
  }
}
