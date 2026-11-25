"use server";

import { after } from "next/server";
import { headers } from "next/headers";
import { deviceLabel } from "@/lib/messaging/push-rules";
import { sendDueMessages } from "@/lib/messaging/send";
import { createSessionClient } from "@/lib/supabase/server";

// A parent's gate alerts on this phone (Stage 10c-4). The database checks that only a parent
// can do this, for their own account, and logs turning alerts on and off.

export type PushDevice = { endpoint: string; p256dh: string; auth: string };
export type PushState = { error?: string; done?: string };

const FAILED = "That didn't work. Check your internet connection and try again.";

function explain(error: { code?: string; message?: string }) {
  return error.code === "42501" || error.code === "23514" ? (error.message ?? FAILED) : FAILED;
}

const valid = (d: PushDevice) =>
  typeof d?.endpoint === "string" && d.endpoint.startsWith("https://") && d.endpoint.length <= 1000 &&
  typeof d.p256dh === "string" && typeof d.auth === "string";

/** Turns alerts on for this phone (also used quietly to keep a phone's details up to date). */
export async function addDevice(device: PushDevice): Promise<PushState> {
  if (!valid(device)) return { error: FAILED };
  const supabase = await createSessionClient();
  const label = deviceLabel((await headers()).get("user-agent") ?? "");
  const { error } = await supabase.rpc("push_device_add", {
    p_endpoint: device.endpoint,
    p_p256dh: device.p256dh,
    p_auth: device.auth,
    p_label: label,
  });
  return error ? { error: explain(error) } : { done: "on" };
}

export async function removeDevice(endpoint: string): Promise<PushState> {
  if (typeof endpoint !== "string") return { error: FAILED };
  const supabase = await createSessionClient();
  const { error } = await supabase.rpc("push_device_remove", { p_endpoint: endpoint });
  return error ? { error: explain(error) } : { done: "off" };
}

export async function sendTestAlert(): Promise<PushState> {
  const supabase = await createSessionClient();
  const { error } = await supabase.rpc("push_test");
  if (error) return { error: explain(error) };
  after(() => sendDueMessages());
  return { done: "test" };
}
