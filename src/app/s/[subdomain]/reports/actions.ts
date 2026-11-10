"use server";

import { createSessionClient } from "@/lib/supabase/server";

// The school calendar, excused absences and automatic absence alerts (Stage 8). The database
// lets only the proprietor and school admins change them, and writes the audit log itself.

export type CalendarFormState = { error?: string; fields?: Record<string, string>; goTo?: string };

const SAVE_FAILED = "That couldn't be saved. Check your internet connection and try again.";

function explain(error: { code?: string; message?: string }): string {
  if (error.code === "42501") return "Only the proprietor or a school admin can do this.";
  if (["23514", "P0002"].includes(error.code ?? "") && error.message && !/constraint|violates/.test(error.message)) return error.message;
  return SAVE_FAILED;
}

const text = (form: FormData, key: string) => String(form.get(key) ?? "").trim();
const isDate = (v: string) => /^\d{4}-\d{2}-\d{2}$/.test(v);

export async function addNonSchoolDay(_prev: CalendarFormState, form: FormData): Promise<CalendarFormState> {
  const day = text(form, "day");
  const name = text(form, "name");
  const fields: Record<string, string> = {};
  if (!isDate(day)) fields.day = "Choose the day.";
  if (name.length < 2) fields.name = "Give it a name, for example \"Independence Day\".";
  if (Object.keys(fields).length) return { fields };
  const supabase = await createSessionClient();
  const { error } = await supabase.rpc("non_school_day_set", { p_day: day, p_name: name.slice(0, 80) });
  if (error) return { error: explain(error) };
  return { goTo: "/settings/calendar?saved=added" };
}

export async function removeNonSchoolDay(day: string): Promise<CalendarFormState> {
  const supabase = await createSessionClient();
  const { error } = await supabase.rpc("non_school_day_remove", { p_day: day });
  if (error) return { error: explain(error) };
  return { goTo: "/settings/calendar?saved=removed" };
}

export async function excuseAbsence(studentId: string, _prev: CalendarFormState, form: FormData): Promise<CalendarFormState> {
  const from = text(form, "from");
  const to = text(form, "to") || from;
  const reason = text(form, "reason");
  const fields: Record<string, string> = {};
  if (!isDate(from)) fields.from = "Choose the first day.";
  if (!isDate(to) || to < from) fields.to = "Choose a last day on or after the first.";
  if (reason.length < 3) fields.reason = "Say briefly why, for example \"Sick, mother called\".";
  if (Object.keys(fields).length) return { fields };
  const supabase = await createSessionClient();
  const { data, error } = await supabase.rpc("excused_absence_set", {
    p_student_id: studentId,
    p_from: from,
    p_to: to,
    p_reason: reason.slice(0, 200),
  });
  if (error) return { error: explain(error) };
  return { goTo: `/students/${studentId}?tab=attendance&saved=excused&count=${Number(data) || 0}` };
}

export async function removeExcuse(studentId: string, day: string): Promise<CalendarFormState> {
  const supabase = await createSessionClient();
  const { error } = await supabase.rpc("excused_absence_remove", { p_student_id: studentId, p_day: day });
  if (error) return { error: explain(error) };
  return { goTo: `/students/${studentId}?tab=attendance&saved=unexcused` };
}

export async function saveAbsenceAuto(_prev: CalendarFormState, form: FormData): Promise<CalendarFormState> {
  const at = text(form, "at");
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(at)) return { fields: { at: "Choose the time to send absence alerts." } };
  const supabase = await createSessionClient();
  const { error } = await supabase.rpc("absence_auto_set", { p_on: form.get("auto") === "on", p_at: at });
  if (error) return { error: explain(error) };
  return { goTo: "/settings/times?saved=auto" };
}
