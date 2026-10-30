"use server";

import { isEmail, normalisePhone, parseLoginId } from "@/lib/login-id";
import type { ImportProblem, ImportRow } from "@/lib/student-import";
import { LEVELS, STATUSES } from "@/lib/students";
import { createSignInAccount, removeUnusedAccount } from "@/lib/supabase/admin";
import { createSessionClient } from "@/lib/supabase/server";

// Classes, students and parents (Stage 4). The database's access rules and functions decide
// who may do what (only the proprietor and school admins change records) and write the audit
// log themselves. These actions tidy and check the input, and explain refusals in plain English.

export type RecordState = {
  error?: string;
  fields?: Record<string, string>;
  goTo?: string;
  notice?: string;
  temporaryPassword?: string;
};

const SAVE_FAILED = "That couldn't be saved. Check your internet connection and try again.";

/** Plain English for the database's refusals. */
function explain(error: { code?: string; message?: string }): string {
  if (error.code === "42501") return "Only the proprietor or a school admin can do this.";
  if (["P0002", "23514", "23505"].includes(error.code ?? "") && error.message && !/constraint|violates/.test(error.message)) {
    return error.message;
  }
  if (error.code === "23505") return "That already exists.";
  if (error.code === "23503") return "That is still in use, so it can't be removed.";
  if (error.code === "23514") return "Some details aren't right. Check them and try again.";
  return SAVE_FAILED;
}

const text = (form: FormData, key: string) => String(form.get(key) ?? "").trim();
const isDate = (v: string) => /^\d{4}-\d{2}-\d{2}$/.test(v);

async function mySchool() {
  const supabase = await createSessionClient();
  const { data } = await supabase.rpc("my_school_id");
  return { supabase, schoolId: (data as string | null) ?? null };
}

// ---------- School year and terms ----------

export async function saveSchoolYear(_prev: RecordState, form: FormData): Promise<RecordState> {
  const name = text(form, "name");
  const startsOn = text(form, "starts_on");
  const endsOn = text(form, "ends_on");
  const fields: Record<string, string> = {};
  if (!/^\d{4}\/\d{4}$/.test(name)) fields.name = "Write the year like 2026/2027.";
  if (!isDate(startsOn)) fields.starts_on = "Choose the first day of the school year.";
  if (!isDate(endsOn)) fields.ends_on = "Choose the last day of the school year.";
  else if (isDate(startsOn) && endsOn <= startsOn) fields.ends_on = "The last day must come after the first day.";

  const terms: { number: number; starts_on: string; ends_on: string }[] = [];
  for (const n of [1, 2, 3]) {
    const s = text(form, `term${n}_start`);
    const e = text(form, `term${n}_end`);
    if (!s && !e) continue;
    if (!isDate(s) || !isDate(e) || e <= s) {
      fields[`term${n}`] = "Give both dates, with the end after the start.";
      continue;
    }
    if (isDate(startsOn) && isDate(endsOn) && (s < startsOn || e > endsOn)) {
      fields[`term${n}`] = "The term must fall inside the school year.";
      continue;
    }
    terms.push({ number: n, starts_on: s, ends_on: e });
  }
  if (Object.keys(fields).length) return { error: "Check the highlighted details.", fields };

  const { supabase, schoolId } = await mySchool();
  if (!schoolId) return { error: explain({ code: "42501" }) };
  const yearId = text(form, "year_id");
  const row = { name, starts_on: startsOn, ends_on: endsOn };
  const saved = yearId
    ? await supabase.from("academic_year").update(row).eq("id", yearId).eq("school_id", schoolId).select("id").single()
    : await supabase.from("academic_year").insert({ ...row, school_id: schoolId, is_current: true }).select("id").single();
  if (saved.error || !saved.data) {
    return saved.error?.code === "23505"
      ? { error: "Check the highlighted details.", fields: { name: "That school year already exists." } }
      : { error: explain(saved.error ?? {}) };
  }
  const id = saved.data.id as string;
  const { error: cleared } = await supabase.from("term").delete().eq("academic_year_id", id).eq("school_id", schoolId);
  if (cleared) return { error: explain(cleared) };
  if (terms.length) {
    const { error } = await supabase
      .from("term")
      .insert(terms.map((t) => ({ ...t, school_id: schoolId, academic_year_id: id })));
    if (error) return { error: explain(error) };
  }
  return { goTo: "/classes?saved=year" };
}

// ---------- Classes ----------

const ARM = /^[A-Za-z0-9]{1,10}$/;
const tidyArm = (arm: string) => (arm.length === 1 ? arm.toUpperCase() : arm.charAt(0).toUpperCase() + arm.slice(1));

export async function addClass(yearId: string, _prev: RecordState, form: FormData): Promise<RecordState> {
  const level = text(form, "level");
  const arm = text(form, "arm");
  const fields: Record<string, string> = {};
  if (!LEVELS.some((l) => l.value === level)) fields.level = "Choose a level.";
  if (!ARM.test(arm)) fields.arm = "Use letters or numbers only, such as A or Gold.";
  if (Object.keys(fields).length) return { error: "Check the highlighted details.", fields };

  const { supabase, schoolId } = await mySchool();
  if (!schoolId) return { error: explain({ code: "42501" }) };
  const { error } = await supabase
    .from("class")
    .insert({ school_id: schoolId, academic_year_id: yearId, level, arm: tidyArm(arm) });
  if (error) {
    return error.code === "23505"
      ? { error: "Check the highlighted details.", fields: { arm: "That class already exists." } }
      : { error: explain(error) };
  }
  return { goTo: "/classes?saved=class" };
}

/** JSS 1 to SS 3, each with the arms given ("A, B"). Classes that already exist are kept. */
export async function addAllClasses(yearId: string, _prev: RecordState, form: FormData): Promise<RecordState> {
  const arms = [...new Set(text(form, "arms").split(/[\s,]+/).filter(Boolean).map(tidyArm))];
  if (!arms.length || arms.length > 8 || !arms.every((a) => ARM.test(a))) {
    return { error: "Check the highlighted details.", fields: { arms: "List the arms, such as A, B or Gold, Blue." } };
  }
  const { supabase, schoolId } = await mySchool();
  if (!schoolId) return { error: explain({ code: "42501" }) };
  const rows = LEVELS.flatMap((l) =>
    arms.map((arm) => ({ school_id: schoolId, academic_year_id: yearId, level: l.value, arm })),
  );
  const { error } = await supabase
    .from("class")
    .upsert(rows, { onConflict: "academic_year_id,level,arm", ignoreDuplicates: true });
  if (error) return { error: explain(error) };
  return { goTo: "/classes?saved=classes" };
}

export async function setClassTeacher(classId: string, teacherId: string | null): Promise<RecordState> {
  const { supabase, schoolId } = await mySchool();
  if (!schoolId) return { error: explain({ code: "42501" }) };
  const { data, error } = await supabase
    .from("class")
    .update({ class_teacher_id: teacherId || null })
    .eq("id", classId)
    .eq("school_id", schoolId)
    .select("id");
  if (error || !data?.length) return { error: explain(error ?? { code: "42501" }) };
  return { notice: "Saved." };
}

export async function removeClass(classId: string): Promise<RecordState> {
  const { supabase, schoolId } = await mySchool();
  if (!schoolId) return { error: explain({ code: "42501" }) };
  const { data, error } = await supabase.from("class").delete().eq("id", classId).eq("school_id", schoolId).select("id");
  if (error) {
    return error.code === "23503"
      ? { error: "This class still has students. Move them to another class first." }
      : { error: explain(error) };
  }
  if (!data?.length) return { error: explain({ code: "42501" }) };
  return { goTo: "/classes?saved=removed" };
}

// ---------- Students ----------

function readStudent(form: FormData) {
  const v = {
    full_name: text(form, "full_name").replace(/\s+/g, " "),
    admission_no: text(form, "admission_no"),
    class_id: text(form, "class_id") || null,
    gender: text(form, "gender") || null,
    date_of_birth: text(form, "date_of_birth") || null,
    admission_date: text(form, "admission_date") || null,
  };
  const today = new Date().toISOString().slice(0, 10);
  const fields: Record<string, string> = {};
  if (v.full_name.length < 2 || v.full_name.length > 120) fields.full_name = "Enter the student's full name.";
  if (!/^[A-Za-z0-9/._-]{1,30}$/.test(v.admission_no)) {
    fields.admission_no = "Use letters, numbers and / . _ - only, such as SAM/0123.";
  }
  if (!v.class_id) fields.class_id = "Choose a class.";
  if (v.gender && !["female", "male"].includes(v.gender)) fields.gender = "Choose female or male.";
  if (v.date_of_birth && (!isDate(v.date_of_birth) || v.date_of_birth > today || v.date_of_birth < "1990-01-01")) {
    fields.date_of_birth = "Check the date of birth.";
  }
  if (v.admission_date && (!isDate(v.admission_date) || v.admission_date > today)) {
    fields.admission_date = "The admission date can't be in the future.";
  }
  return { v, fields };
}

export async function addStudent(_prev: RecordState, form: FormData): Promise<RecordState> {
  const { v, fields } = readStudent(form);
  if (Object.keys(fields).length) return { error: "Check the highlighted details.", fields };
  const { supabase, schoolId } = await mySchool();
  if (!schoolId) return { error: explain({ code: "42501" }) };
  const { data, error } = await supabase.from("student").insert({ ...v, school_id: schoolId }).select("id").single();
  if (error || !data) {
    return error?.code === "23505"
      ? { error: "Check the highlighted details.", fields: { admission_no: "Another student already has this admission number." } }
      : { error: explain(error ?? {}) };
  }
  return { goTo: `/students/${data.id}?saved=added` };
}

export async function updateStudent(studentId: string, _prev: RecordState, form: FormData): Promise<RecordState> {
  const { v, fields } = readStudent(form);
  if (Object.keys(fields).length) return { error: "Check the highlighted details.", fields };
  const { supabase, schoolId } = await mySchool();
  if (!schoolId) return { error: explain({ code: "42501" }) };
  const { data, error } = await supabase
    .from("student")
    .update(v)
    .eq("id", studentId)
    .eq("school_id", schoolId)
    .select("id");
  if (error) {
    return error.code === "23505"
      ? { error: "Check the highlighted details.", fields: { admission_no: "Another student already has this admission number." } }
      : { error: explain(error) };
  }
  if (!data?.length) return { error: explain({ code: "42501" }) };
  return { goTo: `/students/${studentId}?saved=updated` };
}

export async function setStudentStatus(studentId: string, _prev: RecordState, form: FormData): Promise<RecordState> {
  const status = text(form, "status");
  if (!(STATUSES as readonly string[]).includes(status)) return { error: "Choose where the student is now." };
  const { supabase, schoolId } = await mySchool();
  if (!schoolId) return { error: explain({ code: "42501" }) };
  const { data, error } = await supabase
    .from("student")
    .update({ status })
    .eq("id", studentId)
    .eq("school_id", schoolId)
    .select("id");
  if (error || !data?.length) return { error: explain(error ?? { code: "42501" }) };
  return { goTo: `/students/${studentId}?saved=status` };
}

const PHOTO_TYPES: Record<string, string> = { "image/webp": "webp", "image/jpeg": "jpg", "image/png": "png" };

/** Stores a student photo the browser has already shrunk, in the school's private folder. */
export async function setStudentPhoto(studentId: string, form: FormData): Promise<RecordState> {
  const file = form.get("file");
  if (!(file instanceof File) || file.size === 0) return { error: "Choose a photo first." };
  if (!PHOTO_TYPES[file.type]) return { error: "Use a photo (JPG, PNG or WebP)." };
  if (file.size > 1024 * 1024) return { error: "That photo is too big. Try a smaller one." };
  const { supabase, schoolId } = await mySchool();
  if (!schoolId) return { error: explain({ code: "42501" }) };

  const path = `${schoolId}/${studentId}/${crypto.randomUUID()}.${PHOTO_TYPES[file.type]}`;
  const { error: uploaded } = await supabase.storage.from("student-photos").upload(path, file, { contentType: file.type });
  if (uploaded) return { error: SAVE_FAILED };
  const { data: before } = await supabase.from("student").select("photo_path").eq("id", studentId).maybeSingle();
  const { data, error } = await supabase
    .from("student")
    .update({ photo_path: path })
    .eq("id", studentId)
    .eq("school_id", schoolId)
    .select("id");
  if (error || !data?.length) {
    await supabase.storage.from("student-photos").remove([path]);
    return { error: explain(error ?? { code: "42501" }) };
  }
  if (before?.photo_path) await supabase.storage.from("student-photos").remove([before.photo_path]);
  return { goTo: `/students/${studentId}?saved=photo` };
}

export async function removeStudentPhoto(studentId: string): Promise<RecordState> {
  const { supabase, schoolId } = await mySchool();
  if (!schoolId) return { error: explain({ code: "42501" }) };
  const { data: before } = await supabase.from("student").select("photo_path").eq("id", studentId).maybeSingle();
  const { error } = await supabase.from("student").update({ photo_path: null }).eq("id", studentId).eq("school_id", schoolId);
  if (error) return { error: explain(error) };
  if (before?.photo_path) await supabase.storage.from("student-photos").remove([before.photo_path]);
  return { goTo: `/students/${studentId}?saved=photo_removed` };
}

// ---------- Parents and guardians ----------

export async function linkGuardian(studentId: string, _prev: RecordState, form: FormData): Promise<RecordState> {
  const name = text(form, "full_name").replace(/\s+/g, " ");
  const phone = normalisePhone(text(form, "phone"));
  const email = text(form, "email").toLowerCase();
  const relationship = text(form, "relationship").toLowerCase();
  const fields: Record<string, string> = {};
  if (name.length < 2 || name.length > 120) fields.full_name = "Enter their full name.";
  if (!phone) fields.phone = "Enter a Nigerian phone number, such as 0803 123 4567.";
  if (email && !isEmail(email)) fields.email = "Check the email address, or leave it empty.";
  if (relationship.length < 2 || relationship.length > 30) fields.relationship = "Say how they are related, such as mother.";
  if (Object.keys(fields).length) return { error: "Check the highlighted details.", fields };

  const supabase = await createSessionClient();
  const { error } = await supabase.rpc("guardian_link", {
    p_student_id: studentId,
    p_full_name: name,
    p_phone: phone,
    p_email: email || null,
    p_relationship: relationship,
    p_is_primary: form.get("is_primary") === "yes",
  });
  if (error) return { error: explain(error) };
  return { goTo: `/students/${studentId}?saved=parent&tab=parents` };
}

export async function unlinkGuardian(studentId: string, guardianId: string): Promise<RecordState> {
  const { supabase, schoolId } = await mySchool();
  if (!schoolId) return { error: explain({ code: "42501" }) };
  const { data, error } = await supabase
    .from("student_guardian")
    .delete()
    .eq("student_id", studentId)
    .eq("guardian_id", guardianId)
    .eq("school_id", schoolId)
    .select("is_primary");
  if (error || !data?.length) return { error: explain(error ?? { code: "42501" }) };
  // If the main contact was removed, the next parent becomes the main contact.
  if (data[0].is_primary) {
    const { data: next } = await supabase
      .from("student_guardian")
      .select("guardian_id")
      .eq("student_id", studentId)
      .order("created_at")
      .limit(1);
    if (next?.length) {
      await supabase
        .from("student_guardian")
        .update({ is_primary: true })
        .eq("student_id", studentId)
        .eq("guardian_id", next[0].guardian_id);
    }
  }
  return { goTo: `/students/${studentId}?saved=unlinked&tab=parents` };
}

export async function makeMainContact(studentId: string, guardianId: string): Promise<RecordState> {
  const { supabase, schoolId } = await mySchool();
  if (!schoolId) return { error: explain({ code: "42501" }) };
  const { error: cleared } = await supabase
    .from("student_guardian")
    .update({ is_primary: false })
    .eq("student_id", studentId)
    .eq("school_id", schoolId)
    .eq("is_primary", true);
  if (cleared) return { error: explain(cleared) };
  const { error } = await supabase
    .from("student_guardian")
    .update({ is_primary: true })
    .eq("student_id", studentId)
    .eq("guardian_id", guardianId)
    .eq("school_id", schoolId);
  if (error) return { error: explain(error) };
  return { goTo: `/students/${studentId}?saved=main&tab=parents` };
}

export async function updateGuardian(guardianId: string, _prev: RecordState, form: FormData): Promise<RecordState> {
  const name = text(form, "full_name").replace(/\s+/g, " ");
  const phone = normalisePhone(text(form, "phone"));
  const email = text(form, "email").toLowerCase();
  const address = text(form, "address");
  const fields: Record<string, string> = {};
  if (name.length < 2 || name.length > 120) fields.full_name = "Enter their full name.";
  if (!phone) fields.phone = "Enter a Nigerian phone number, such as 0803 123 4567.";
  if (email && !isEmail(email)) fields.email = "Check the email address, or leave it empty.";
  if (address.length > 300) fields.address = "Keep the address under 300 characters.";
  if (Object.keys(fields).length) return { error: "Check the highlighted details.", fields };

  const { supabase, schoolId } = await mySchool();
  if (!schoolId) return { error: explain({ code: "42501" }) };
  const { data, error } = await supabase
    .from("guardian")
    .update({ full_name: name, phone, email: email || null, address: address || null })
    .eq("id", guardianId)
    .eq("school_id", schoolId)
    .select("id");
  if (error) {
    return error.code === "23505"
      ? { error: "Check the highlighted details.", fields: { phone: "Another parent already has this phone number." } }
      : { error: explain(error) };
  }
  if (!data?.length) return { error: explain({ code: "42501" }) };
  return { goTo: `/guardians/${guardianId}?saved=updated` };
}

/** NDPA: when and how the parent agreed to the school keeping their data and messaging them. */
export async function recordConsent(guardianId: string, _prev: RecordState, form: FormData): Promise<RecordState> {
  const on = text(form, "consent_on");
  const method = text(form, "consent_method");
  const today = new Date().toISOString().slice(0, 10);
  const fields: Record<string, string> = {};
  if (!isDate(on) || on > today) fields.consent_on = "Choose the date they gave consent (not in the future).";
  if (method.length < 2 || method.length > 60) fields.consent_method = "Say how they gave consent, such as Paper form.";
  if (Object.keys(fields).length) return { error: "Check the highlighted details.", fields };

  const { supabase, schoolId } = await mySchool();
  if (!schoolId) return { error: explain({ code: "42501" }) };
  const { data, error } = await supabase
    .from("guardian")
    .update({ consent_on: on, consent_method: method })
    .eq("id", guardianId)
    .eq("school_id", schoolId)
    .select("id");
  if (error || !data?.length) return { error: explain(error ?? { code: "42501" }) };
  return { goTo: `/guardians/${guardianId}?saved=consent` };
}

// ---------- Parent and student logins (from their record) ----------

/** A parent signs in with the phone number on their record; a student with an email or phone the admin gives. */
export async function giveLogin(
  role: "parent" | "student",
  recordId: string,
  _prev: RecordState,
  form: FormData,
): Promise<RecordState> {
  const supabase = await createSessionClient();
  const { data: rows, error: notAllowed } = await supabase.rpc("family_login_check", {
    p_role: role,
    p_record_id: recordId,
  });
  if (notAllowed) return { error: explain(notAllowed) };
  const record = (rows as { full_name: string; phone: string | null; email: string | null }[] | null)?.[0];
  if (!record) return { error: "Record not found." };

  let contact: { email?: string; phone?: string };
  if (role === "parent") {
    contact = { phone: record.phone! };
  } else {
    const login = parseLoginId(text(form, "login"));
    if (!login) {
      return {
        error: "Check the highlighted details.",
        fields: { login: "Enter an email address or a Nigerian phone number the student will sign in with." },
      };
    }
    contact = login.kind === "email" ? { email: login.email } : { phone: login.phone };
  }

  const account = await createSignInAccount(contact);
  if ("error" in account) {
    return account.error === "taken"
      ? { error: "This phone number or email already has a Wardwise account. Use a different one." }
      : { error: "The login could not be created. Please try again." };
  }
  const { error } = await supabase.rpc("people_add_family", {
    p_user_id: account.userId,
    p_role: role,
    p_record_id: recordId,
    p_email: contact.email ?? null,
    p_phone: contact.phone ?? null,
  });
  if (error) {
    await removeUnusedAccount(account.userId);
    return { error: explain(error) };
  }
  return { temporaryPassword: account.temporaryPassword };
}

// ---------- Spreadsheet import ----------

export type ImportResult = {
  error?: string;
  problems?: ImportProblem[];
  ready?: number;
  students?: number;
  newGuardians?: number;
};

/** Checks every row (save = false), or saves them all at once (save = true). */
export async function importStudents(rows: ImportRow[], fileName: string, save: boolean): Promise<ImportResult> {
  if (!Array.isArray(rows) || rows.length === 0) return { error: "The file has no student rows." };
  if (rows.length > 2000) return { error: "The file has more than 2,000 rows. Split it into smaller files." };
  const supabase = await createSessionClient();
  const { data, error } = await supabase.rpc("students_import", {
    p_rows: rows,
    p_file_name: fileName.slice(0, 120),
    p_save: save,
  });
  if (error) return { error: explain(error) };
  const result = data as { errors: ImportProblem[]; rows?: number; students?: number; new_guardians?: number };
  if (result.errors.length) return { problems: result.errors };
  return save ? { students: result.students, newGuardians: result.new_guardians } : { ready: result.rows };
}

// ---------- ID cards (Stage 5) ----------

/** Cards for every student at school who has none yet. */
export async function issueMissingCards(): Promise<RecordState> {
  const supabase = await createSessionClient();
  const { data, error } = await supabase.rpc("cards_issue_missing");
  if (error) return { error: explain(error) };
  return { goTo: `/cards?made=${data as number}` };
}

export async function issueCard(studentId: string): Promise<RecordState> {
  const supabase = await createSessionClient();
  const { error } = await supabase.rpc("card_issue", { p_student_id: studentId });
  if (error) return { error: explain(error) };
  return { goTo: `/students/${studentId}?saved=card&tab=card` };
}

const REASONS = ["lost", "damaged", "stolen", "other"];

/** FR-4.4: the old card stops working at once, and a new one is made in the same step. */
export async function reissueCard(studentId: string, _prev: RecordState, form: FormData): Promise<RecordState> {
  const reason = text(form, "reason");
  if (!REASONS.includes(reason)) return { error: "Choose why the card is being replaced." };
  const supabase = await createSessionClient();
  const { error } = await supabase.rpc("card_reissue", { p_student_id: studentId, p_reason: reason });
  if (error) return { error: explain(error) };
  return { goTo: `/students/${studentId}?saved=reissued&tab=card` };
}
