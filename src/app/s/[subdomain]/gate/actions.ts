"use server";

import { after } from "next/server";
import type { GateResult } from "@/lib/gate";
import { sendDueMessages } from "@/lib/messaging/send";
import { signStudentPhotos } from "@/lib/supabase/admin";
import { createSessionClient } from "@/lib/supabase/server";

// The gate (Stage 6). Every decision is made by the database's gate functions, which also
// check who is asking and which school they belong to. These actions only pass the scan on,
// add a short-lived link to the student's photo, and turn failures into "Not saved".

export type RecentScan = {
  event_id: string;
  at: string;
  kind: "in" | "out";
  method: "camera" | "scanner" | "manual";
  gate: string;
  full_name: string;
  class_label: string | null;
  is_late: boolean;
  corrected: boolean;
};

export type Found = { student_id: string; full_name: string; class_label: string | null; photo_url: string | null; today: "none" | "in" | "out" };

export type GateReply = { result: GateResult; recent?: RecentScan[] };

const NOT_SAVED: GateReply = { result: { state: "not_saved" } };

async function withPhoto(result: GateResult): Promise<GateResult> {
  const path = result.student?.photo_path;
  if (!path) return result;
  const links = await signStudentPhotos([path]);
  return { ...result, student: { ...result.student!, photo_url: links[path] } };
}

async function reply(supabase: Awaited<ReturnType<typeof createSessionClient>>, result: GateResult): Promise<GateReply> {
  // Parents' messages are sent after the officer has the answer, so the scan never waits.
  if (result.state === "checked_in" || result.state === "checked_out") after(() => sendDueMessages());
  const [withLink, { data: recent }] = await Promise.all([withPhoto(result), supabase.rpc("gate_recent")]);
  return { result: withLink, recent: (recent as RecentScan[] | null) ?? undefined };
}

const gateName = (gate: string) => gate.trim().slice(0, 40) || "Main gate";

/** A scan from the camera or a handheld scanner. */
export async function scanCode(code: string, method: "camera" | "scanner", gate: string, confirmReentry = false): Promise<GateReply> {
  const supabase = await createSessionClient();
  const { data, error } = await supabase.rpc("gate_scan", {
    p_code: code.slice(0, 200),
    p_method: method,
    p_gate: gateName(gate),
    p_confirm_reentry: confirmReentry,
  });
  if (error || !data) return NOT_SAVED;
  return reply(supabase, data as GateResult);
}

/** A manual entry for a student found by search, with a reason (FR-5.7). */
export async function recordManual(
  studentId: string,
  reason: string,
  note: string,
  gate: string,
  confirmReentry = false,
): Promise<GateReply & { error?: string }> {
  const supabase = await createSessionClient();
  const { data, error } = await supabase.rpc("gate_manual", {
    p_student_id: studentId,
    p_reason: reason,
    p_note: note.trim().slice(0, 200),
    p_gate: gateName(gate),
    p_confirm_reentry: confirmReentry,
  });
  if (error?.code === "23514") return { ...NOT_SAVED, error: error.message };
  if (error || !data) return NOT_SAVED;
  return reply(supabase, data as GateResult);
}

/** Students at this school by name or admission number: name, class, photo and today's state. */
export async function findStudents(query: string): Promise<Found[] | null> {
  const supabase = await createSessionClient();
  const { data, error } = await supabase.rpc("gate_search", { p_query: query.slice(0, 60) });
  if (error) return null;
  const rows = (data as (Omit<Found, "photo_url"> & { photo_path: string | null })[]) ?? [];
  const links = await signStudentPhotos(rows.map((r) => r.photo_path ?? ""));
  return rows.map(({ photo_path, ...r }) => ({ ...r, photo_url: photo_path ? (links[photo_path] ?? null) : null }));
}

/** The last 10 entries today, for the side panel. */
export async function recentScans(): Promise<RecentScan[] | null> {
  const supabase = await createSessionClient();
  const { data, error } = await supabase.rpc("gate_recent");
  return error ? null : ((data as RecentScan[]) ?? []);
}
