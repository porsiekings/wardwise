"use server";

import { after } from "next/server";
import { sendDueMessages } from "@/lib/messaging/send";
import { createSessionClient } from "@/lib/supabase/server";
import { WAEC, type Band } from "@/lib/grading";

// Academics and results (step 8). The database decides who may enter, comment and publish,
// checks every value, and writes the audit log; these pass the values on in plain English.

export type ResultState = { error?: string; goTo?: string; saved?: number; fields?: Record<string, string> };

const SAVE_FAILED = "That didn't save. Check your internet connection and try again.";

function explain(error: { code?: string; message?: string }) {
  if (["42501", "23514", "P0002"].includes(error.code ?? "") && error.message && !/constraint|violates/.test(error.message)) return error.message;
  return SAVE_FAILED;
}

/** A box left empty means "no score yet"; otherwise a number, at most one decimal place. */
function scoreValue(raw: FormDataEntryValue | null): number | null | "bad" {
  const text = String(raw ?? "").trim();
  if (!text) return null;
  if (!/^\d{1,3}([.,]\d)?$/.test(text)) return "bad";
  return Number(text.replace(",", "."));
}

export type ScoreInput = { student: string; ca: string; exam: string };
export type SheetState = { error?: string; failed?: Record<string, string>; saved?: number };

/** Saves every changed pupil on the score sheet at once. Each problem is reported against its pupil. */
export async function saveScores(term: string, subject: string, klass: string, rows: ScoreInput[]): Promise<SheetState> {
  const supabase = await createSessionClient();
  const failed: Record<string, string> = {};
  for (const r of rows) {
    const ca = scoreValue(r.ca);
    const exam = scoreValue(r.exam);
    if (ca === "bad" || exam === "bad") {
      failed[r.student] = "Use numbers only, for example 32 or 32.5.";
      continue;
    }
    const { error } = await supabase.rpc("score_set", { p_term: term, p_subject: subject, p_class: klass, p_student: r.student, p_ca: ca, p_exam: exam });
    if (error) failed[r.student] = explain(error);
  }
  if (Object.keys(failed).length) return { failed, error: "Some scores didn't save. They're marked in red below." };
  return { saved: Date.now() };
}

export async function saveNote(term: string, student: string, which: "teacher" | "recommendation" | "principal", _prev: ResultState, form: FormData): Promise<ResultState> {
  const text = String(form.get("text") ?? "").trim();
  const supabase = await createSessionClient();
  const { error } = await supabase.rpc("result_note_set", { p_term: term, p_student: student, p_which: which, p_text: text });
  if (error) return { error: explain(error) };
  return { saved: Date.now() };
}

/** Publishes one class, or every class when `klass` is null. */
export async function publishResults(term: string, klass: string | null, back: string): Promise<ResultState> {
  const supabase = await createSessionClient();
  const { data, error } = await supabase.rpc("results_publish", { p_term: term, p_class: klass });
  if (error) return { error: explain(error) };
  // Parents with alerts on get "Results are ready": send them now, after answering.
  after(() => sendDueMessages().catch(() => undefined));
  return { goTo: `${back}${back.includes("?") ? "&" : "?"}saved=published&count=${Number(data) || 0}` };
}

export async function saveGrading(_prev: ResultState, form: FormData): Promise<ResultState> {
  const ca = Number(String(form.get("ca") ?? "").trim());
  const fields: Record<string, string> = {};
  if (!Number.isInteger(ca) || ca < 0 || ca > 100) fields.ca = "Write a whole number from 0 to 100.";
  const bands: Band[] = WAEC.map((b) => {
    const min = Number(String(form.get(`min-${b.grade}`) ?? "").trim());
    if (!Number.isFinite(min) || min < 0 || min > 100) fields[`min-${b.grade}`] = "0 to 100";
    return { grade: b.grade, min, remark: String(form.get(`remark-${b.grade}`) ?? b.remark).trim().slice(0, 30) || b.remark };
  });
  if (bands.some((b, i) => i > 0 && b.min >= bands[i - 1].min)) fields.bands = "Each grade must start lower than the one above it.";
  if (bands[bands.length - 1].min !== 0) fields.bands = "The last grade must start at 0.";
  if (Object.keys(fields).length) return { fields };
  const supabase = await createSessionClient();
  const { error } = await supabase.rpc("grading_set", {
    p_ca_max: ca,
    p_bands: bands,
    p_show_position: form.get("position") === "on",
    p_show_ca_early: form.get("early") === "on",
  });
  if (error) return { error: explain(error) };
  return { goTo: "/settings/grading?saved=1" };
}
