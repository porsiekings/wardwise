import "server-only";
import webpush from "web-push";
import type { SupabaseClient } from "@supabase/supabase-js";
import { alertPayload, isGone, practicePush, pushRoute, type PushOutcome } from "./push-rules";
import type { Outcome } from "./sandbox";

// Sends one queued push alert to every phone the parent turned alerts on for (Stage 10c-4).
// It counts as sent if at least one phone took it; otherwise the database sends an SMS instead.

type Target = { endpoint: string; p256dh: string; auth: string };

function vapid() {
  const publicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
  const privateKey = process.env.VAPID_PRIVATE_KEY;
  const subject = process.env.VAPID_SUBJECT;
  return publicKey && privateKey && subject ? { publicKey, privateKey, subject } : null;
}

async function realPush(t: Target, payload: string): Promise<PushOutcome> {
  const details = vapid();
  if (!details) return { ok: false, gone: false, error: "Push alerts are not set up on this server." };
  try {
    await webpush.sendNotification({ endpoint: t.endpoint, keys: { p256dh: t.p256dh, auth: t.auth } }, payload, {
      vapidDetails: details,
      TTL: 60 * 60, // an alert more than an hour late is no use
      urgency: "high",
      timeout: 10_000,
    });
    return { ok: true };
  } catch (e) {
    const status = (e as { statusCode?: number }).statusCode;
    return { ok: false, gone: isGone(status), error: `The push service said no (${status ?? "no answer"}).` };
  }
}

export async function sendPush(db: SupabaseClient, m: { id: string; to_phone: string; body: string }): Promise<Outcome> {
  const { data } = await db.rpc("push_targets", { p_message_id: m.id });
  const targets = (data as Target[] | null) ?? [];
  if (!targets.length) return { ok: false, error: "No phone has alerts turned on." };

  const payload = JSON.stringify(alertPayload(m.body));
  let took = 0;
  let lastError = "No phone accepted the alert.";
  for (const t of targets) {
    const route = pushRoute(m.to_phone, t.endpoint);
    if (route.route === "refused") {
      lastError = route.error;
      continue;
    }
    const outcome = route.route === "practice" ? practicePush(t.endpoint) : await realPush(t, payload);
    await db.rpc("push_device_used", { p_endpoint: t.endpoint, p_gone: !outcome.ok && outcome.gone });
    if (outcome.ok) took++;
    else lastError = outcome.error;
  }
  return took ? { ok: true, ref: `push-${took}-${m.id.slice(0, 8)}` } : { ok: false, error: lastError };
}
