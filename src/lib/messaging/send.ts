import "server-only";
import { createClient } from "@supabase/supabase-js";
import { sendPush } from "./push";
import { sandboxSend, sendingAllowed, type Channel } from "./sandbox";

// The sender: takes due messages from the queue, sends them through the practice sender, and
// reports back. The database decides retries and the SMS fallback (message_result). Run after
// each scan, after absence alerts, and by the scheduled job once hosting is set up.

type Due = { id: string; channel: Channel | "push"; to_phone: string; body: string; attempts: number };

function serverClient() {
  return createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SECRET_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

export async function sendDueMessages({ rounds = 6 } = {}) {
  if (!sendingAllowed(process.env.MESSAGING_MODE)) return { sent: 0, failed: 0, off: true };
  const db = serverClient();
  const retrySeconds = Number(process.env.MESSAGING_RETRY_SECONDS ?? 60);
  let sent = 0;
  let failed = 0;
  // A few rounds, so an SMS fallback made in one round is sent in the next.
  for (let round = 0; round < rounds; round++) {
    const { data, error } = await db.rpc("messages_claim", { p_limit: 20 });
    if (error || !data?.length) break;
    for (const m of data as Due[]) {
      // Push (Stage 10c-4) goes to the parent's phones; WhatsApp and SMS through the practice sender.
      const outcome = m.channel === "push" ? await sendPush(db, m) : sandboxSend(m.channel, m.to_phone, m.body, m.id);
      await db.rpc("message_result", {
        p_id: m.id,
        p_ok: outcome.ok,
        p_provider_ref: outcome.ok ? outcome.ref : null,
        p_error: outcome.ok ? null : outcome.error,
        p_retry_seconds: Number.isFinite(retrySeconds) ? retrySeconds : 60,
      });
      if (outcome.ok) {
        // The practice phone "receives" it at once. Push services don't report delivery, so a
        // push stays "sent".
        if (m.channel !== "push") await db.rpc("message_delivered", { p_id: m.id });
        sent++;
      } else {
        failed++;
      }
    }
  }
  return { sent, failed, off: false };
}
