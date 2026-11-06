"use server";

import { after } from "next/server";
import { sendDueMessages } from "@/lib/messaging/send";
import { createSessionClient } from "@/lib/supabase/server";

// Parent messages (Stage 7, sandbox only). The database lets only the proprietor and school
// admins change wording, budgets and parents' choices, or send absence alerts, and writes the
// audit log itself. These actions tidy the input and explain refusals in plain English.

export type MessageFormState = { error?: string; fields?: Record<string, string>; goTo?: string };

const SAVE_FAILED = "That couldn't be saved. Check your internet connection and try again.";

function explain(error: { code?: string; message?: string }): string {
  if (error.code === "42501") return "Only the proprietor or a school admin can do this.";
  if (error.code === "23514" && error.message && !/constraint|violates/.test(error.message)) return error.message;
  return SAVE_FAILED;
}

const text = (form: FormData, key: string) => String(form.get(key) ?? "").trim();

export async function saveTemplate(kind: string, _prev: MessageFormState, form: FormData): Promise<MessageFormState> {
  const body = form.get("reset") === "1" ? "" : text(form, "body");
  if (body && !body.includes("{first_name}")) {
    return { fields: { body: "Keep {first_name} in the message, so parents know which child it is about." } };
  }
  const supabase = await createSessionClient();
  const { error } = await supabase.rpc("message_template_set", { p_kind: kind, p_body: body || null });
  if (error) return { error: explain(error) };
  return { goTo: `/settings/messages?saved=${body ? "wording" : "reset"}` };
}

/** Back to Wardwise's wording for one message. */
export async function resetTemplate(kind: string): Promise<MessageFormState> {
  const supabase = await createSessionClient();
  const { error } = await supabase.rpc("message_template_set", { p_kind: kind, p_body: null });
  if (error) return { error: explain(error) };
  return { goTo: "/settings/messages?saved=reset" };
}

export async function saveBudget(_prev: MessageFormState, form: FormData): Promise<MessageFormState> {
  const raw = text(form, "budget").replaceAll(",", "");
  const budget = raw ? Number(raw) : null;
  if (budget !== null && (!Number.isInteger(budget) || budget < 1 || budget > 1_000_000)) {
    return { fields: { budget: "Enter a whole number of messages, or leave it empty for no limit." } };
  }
  const supabase = await createSessionClient();
  const { error } = await supabase.rpc("message_budget_set", { p_budget: budget });
  if (error) return { error: explain(error) };
  return { goTo: "/settings/messages?saved=budget" };
}

export async function sendAbsenceAlerts(): Promise<MessageFormState> {
  const supabase = await createSessionClient();
  const { data, error } = await supabase.rpc("absence_alerts_send");
  if (error) return { error: explain(error) };
  after(() => sendDueMessages());
  return { goTo: `/today?saved=absence&count=${Number(data) || 0}` };
}

export async function saveGuardianChoices(guardianId: string, _prev: MessageFormState, form: FormData): Promise<MessageFormState> {
  const supabase = await createSessionClient();
  const { data, error } = await supabase
    .from("guardian")
    .update({ notify_arrivals: form.get("arrivals") === "on", notify_departures: form.get("departures") === "on" })
    .eq("id", guardianId)
    .select("id");
  if (error || !data?.length) return { error: explain(error ?? { code: "42501" }) };
  return { goTo: `/guardians/${guardianId}?saved=choices` };
}

/** Sends anything waiting now (the practice sender; retries that are due). */
export async function sendWaitingNow(): Promise<MessageFormState> {
  const supabase = await createSessionClient();
  const { data: admin } = await supabase.rpc("is_school_admin");
  if (!admin) return { error: explain({ code: "42501" }) };
  const result = await sendDueMessages();
  return { goTo: `/messages?saved=${result.off ? "off" : "sent"}` };
}
