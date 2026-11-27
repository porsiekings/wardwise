"use server";

import { after } from "next/server";
import { sendDueMessages } from "@/lib/messaging/send";
import { createSessionClient } from "@/lib/supabase/server";

// Chats (step 7). The database decides who may write to whom and keeps each chat to its two
// sides; these only pass the words on and say what went wrong in plain English.

export type ChatState = { error?: string; goTo?: string; sent?: number };

const SEND_FAILED = "Your message didn't send. Check your internet connection and try again.";

function explain(error: { code?: string; message?: string }) {
  if (["42501", "23514", "P0002"].includes(error.code ?? "") && error.message && !/constraint|violates/.test(error.message)) return error.message;
  return SEND_FAILED;
}

/** Opens the chat with someone I may write to, starting it if needed. */
export async function startChat(otherId: string): Promise<ChatState> {
  const supabase = await createSessionClient();
  const { data, error } = await supabase.rpc("chat_start", { p_other: otherId });
  if (error) return { error: explain(error) };
  return { goTo: `/chats/${data}` };
}

export async function sendChat(chatId: string, _prev: ChatState, form: FormData): Promise<ChatState> {
  const body = String(form.get("body") ?? "").trim();
  if (!body) return { error: "Write a message first." };
  const supabase = await createSessionClient();
  const { error } = await supabase.rpc("chat_send", { p_chat: chatId, p_body: body.slice(0, 2000) });
  if (error) return { error: explain(error) };
  // A staff reply may have queued a push alert for the family: send it now, after answering.
  after(() => sendDueMessages().catch(() => undefined));
  return { sent: Date.now() };
}
