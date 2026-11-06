"use server";

import { createSessionClient } from "@/lib/supabase/server";

// The office's side of the gate (Stage 6): school times, fixing a wrong entry and early
// dismissal. The database lets only the proprietor and school admins do these, and writes the
// audit log itself. These actions tidy the input and explain refusals in plain English.

export type GateFormState = { error?: string; fields?: Record<string, string>; goTo?: string };

const SAVE_FAILED = "That couldn't be saved. Check your internet connection and try again.";

function explain(error: { code?: string; message?: string }): string {
  if (error.code === "42501") return "Only the proprietor or a school admin can do this.";
  if (["23514", "23505", "P0002"].includes(error.code ?? "") && error.message && !/constraint|violates/.test(error.message)) {
    return error.message;
  }
  return SAVE_FAILED;
}

const text = (form: FormData, key: string) => String(form.get(key) ?? "").trim();
const isTime = (v: string) => /^([01]\d|2[0-3]):[0-5]\d$/.test(v);

export async function saveSchoolTimes(_prev: GateFormState, form: FormData): Promise<GateFormState> {
  const start = text(form, "start");
  const late = text(form, "late");
  const close = text(form, "close");
  const closeFriday = text(form, "close_friday");
  const wait = Number(text(form, "wait"));
  const fields: Record<string, string> = {};
  if (!isTime(start)) fields.start = "Enter the time school starts.";
  if (!isTime(late)) fields.late = "Enter the time after which students are late.";
  if (!isTime(close)) fields.close = "Enter the time school closes.";
  if (closeFriday && !isTime(closeFriday)) fields.close_friday = "Enter Friday's closing time, or leave it empty.";
  if (!Number.isInteger(wait) || wait < 5 || wait > 300) fields.wait = "Enter a number of seconds from 5 to 300.";
  if (!fields.late && !fields.start && late < start) fields.late = "Late can't be before the start time.";
  if (!fields.close && !fields.late && close <= late) fields.close = "Closing time must be after the late time.";
  if (closeFriday && !fields.close_friday && !fields.late && closeFriday <= late) {
    fields.close_friday = "Friday's closing time must be after the late time.";
  }
  if (Object.keys(fields).length) return { fields };

  const supabase = await createSessionClient();
  const { error } = await supabase.rpc("school_times_set", {
    p_start: start,
    p_late: late,
    p_close: close,
    p_duplicate_seconds: wait,
    p_close_friday: closeFriday || null,
  });
  if (error) return { error: explain(error) };
  return { goTo: "/settings/times?saved=times" };
}

export async function correctEntry(eventId: string, _prev: GateFormState, form: FormData): Promise<GateFormState> {
  const reason = text(form, "reason");
  if (reason.length < 3) return { fields: { reason: "Say briefly why this entry is wrong." } };
  const supabase = await createSessionClient();
  const { error } = await supabase.rpc("gate_correct", { p_event_id: eventId, p_reason: reason.slice(0, 200) });
  if (error) return { error: explain(error) };
  return { goTo: "/today?saved=fixed&tab=entries" };
}

export async function clearToLeave(studentId: string, _prev: GateFormState, form: FormData): Promise<GateFormState> {
  const reason = text(form, "reason");
  if (reason.length < 3) return { fields: { reason: "Say briefly why the student may leave early." } };
  const supabase = await createSessionClient();
  const { error } = await supabase.rpc("early_dismissal_set", { p_student_id: studentId, p_reason: reason.slice(0, 200) });
  if (error) return { error: explain(error) };
  return { goTo: `/students/${studentId}?saved=cleared` };
}
