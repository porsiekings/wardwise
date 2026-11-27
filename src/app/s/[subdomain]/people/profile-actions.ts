"use server";

import { removeStaffRecordFiles, signStaffRecord } from "@/lib/supabase/admin";
import { createSessionClient } from "@/lib/supabase/server";
import { recordFileProblem, staffRecordPath } from "@/lib/teaching";

// Staff profiles (step 6): the subject list, who teaches what, and certificates. The database
// lets only the proprietor and school admins do these, and writes the audit log itself.

export type ProfileState = { error?: string; fields?: Record<string, string>; goTo?: string; url?: string };

const SAVE_FAILED = "That couldn't be saved. Check your internet connection and try again.";

function explain(error: { code?: string; message?: string }): string {
  if (error.code === "42501") return error.message?.startsWith("You cannot") ? error.message : "Only the proprietor or a school admin can do this.";
  if (["23514", "23505", "P0002"].includes(error.code ?? "") && error.message && !/constraint|violates|duplicate key/.test(error.message)) {
    return error.message;
  }
  return SAVE_FAILED;
}

const text = (form: FormData, key: string) => String(form.get(key) ?? "").trim();

// ---------- The subject list ----------

export async function startSubjects(): Promise<ProfileState> {
  const supabase = await createSessionClient();
  const { data, error } = await supabase.rpc("subject_seed_defaults");
  if (error) return { error: explain(error) };
  return { goTo: `/settings/subjects?saved=started&count=${Number(data) || 0}` };
}

export async function addSubject(_prev: ProfileState, form: FormData): Promise<ProfileState> {
  const name = text(form, "name");
  if (name.length < 2 || name.length > 40) return { fields: { name: "Write the subject's name (2 to 40 letters)." } };
  const supabase = await createSessionClient();
  const { error } = await supabase.rpc("subject_add", { p_name: name });
  if (error) return error.code === "23505" ? { fields: { name: explain(error) } } : { error: explain(error) };
  return { goTo: "/settings/subjects?saved=added" };
}

export async function renameSubject(subjectId: string, _prev: ProfileState, form: FormData): Promise<ProfileState> {
  const name = text(form, "name");
  if (name.length < 2 || name.length > 40) return { fields: { name: "Write the subject's name (2 to 40 letters)." } };
  const supabase = await createSessionClient();
  const { error } = await supabase.rpc("subject_rename", { p_subject: subjectId, p_name: name });
  if (error) return error.code === "23505" ? { fields: { name: explain(error) } } : { error: explain(error) };
  return { goTo: "/settings/subjects?saved=renamed" };
}

export async function removeSubject(subjectId: string): Promise<ProfileState> {
  const supabase = await createSessionClient();
  const { error } = await supabase.rpc("subject_remove", { p_subject: subjectId });
  if (error) return { error: explain(error) };
  return { goTo: "/settings/subjects?saved=removed" };
}

// ---------- Who teaches what ----------

/** Saves the classes where this person teaches the chosen subject (none ticked: removes it). */
export async function setTeaching(teacherId: string, fixedSubject: string | null, _prev: ProfileState, form: FormData): Promise<ProfileState> {
  const subjectId = fixedSubject ?? text(form, "subject");
  if (!subjectId) return { fields: { subject: "Choose a subject." } };
  const classes = form.getAll("class").map(String).filter(Boolean);
  if (!fixedSubject && classes.length === 0) return { fields: { classes: "Tick at least one class." } };
  const supabase = await createSessionClient();
  const { error } = await supabase.rpc("teaching_set", { p_teacher: teacherId, p_subject: subjectId, p_classes: classes });
  if (error) return { error: explain(error) };
  return { goTo: `/people/${teacherId}?saved=${classes.length ? "teaching" : "teaching_removed"}` };
}

export async function removeTeaching(teacherId: string, subjectId: string): Promise<ProfileState> {
  const supabase = await createSessionClient();
  const { error } = await supabase.rpc("teaching_set", { p_teacher: teacherId, p_subject: subjectId, p_classes: [] });
  if (error) return { error: explain(error) };
  return { goTo: `/people/${teacherId}?saved=teaching_removed` };
}

// ---------- Certificates and qualifications ----------

export async function addRecord(userId: string, _prev: ProfileState, form: FormData): Promise<ProfileState> {
  const kind = text(form, "kind");
  const title = text(form, "title");
  const institution = text(form, "institution");
  const yearText = text(form, "year");
  const year = yearText ? Number(yearText) : null;
  const file = form.get("file");
  const fields: Record<string, string> = {};
  if (!["degree", "teaching", "other"].includes(kind)) fields.kind = "Choose what it is.";
  if (title.length < 2 || title.length > 80) fields.title = 'Write its name, for example "B.Ed. Mathematics".';
  if (institution && (institution.length < 2 || institution.length > 80)) fields.institution = "Write where it's from (2 to 80 letters), or leave it empty.";
  if (year !== null && (!Number.isInteger(year) || year < 1950 || year > new Date().getFullYear() + 1)) fields.year = "Write the year, for example 2015, or leave it empty.";
  const fileProblem = recordFileProblem(file);
  if (fileProblem) fields.file = fileProblem;
  if (Object.keys(fields).length) return { fields };

  const supabase = await createSessionClient();
  const { data: me } = await supabase.rpc("my_membership");
  const schoolId = (me as { school_id: string | null } | null)?.school_id;
  if (!schoolId) return { goTo: "/sign-in" };

  let path: string | null = null;
  if (file instanceof File && file.size > 0) {
    path = staffRecordPath(schoolId, userId, file.type);
    const { error: upload } = await supabase.storage.from("staff-records").upload(path, file, { contentType: file.type });
    if (upload) return { error: "The document couldn't be stored. Check your internet connection and try again." };
  }
  const { error } = await supabase.rpc("staff_record_add", {
    p_user: userId,
    p_kind: kind,
    p_title: title,
    p_institution: institution || null,
    p_year: year,
    p_path: path,
  });
  if (error) {
    if (path) await removeStaffRecordFiles([path]);
    return { error: explain(error) };
  }
  return { goTo: `/people/${userId}/records?saved=record` };
}

/** Opens a document: the database logs the opening first, then a two-minute link is made. */
export async function openRecord(recordId: string): Promise<ProfileState> {
  const supabase = await createSessionClient();
  const { data, error } = await supabase.rpc("staff_record_file", { p_record: recordId });
  if (error) return { error: explain(error) };
  const url = await signStaffRecord(String(data));
  return url ? { url } : { error: "The document couldn't be opened. Try again." };
}

export async function removeRecord(userId: string, recordId: string): Promise<ProfileState> {
  const supabase = await createSessionClient();
  const { data, error } = await supabase.rpc("staff_record_remove", { p_record: recordId });
  if (error) return { error: explain(error) };
  if (data) await removeStaffRecordFiles([String(data)]);
  return { goTo: `/people/${userId}/records?saved=record_removed` };
}

export async function deleteAllRecords(userId: string): Promise<ProfileState> {
  const supabase = await createSessionClient();
  const { data, error } = await supabase.rpc("staff_records_delete_all", { p_user: userId });
  if (error) return { error: explain(error) };
  await removeStaffRecordFiles((data as string[] | null) ?? []);
  return { goTo: `/people/${userId}/records?saved=records_deleted` };
}
