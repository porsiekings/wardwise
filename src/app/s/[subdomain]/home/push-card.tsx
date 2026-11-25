"use client";

import { useEffect, useState } from "react";
import { IconTile, Pill } from "@/components/app";
import { BellIcon } from "@/components/icons";
import { cardClass, errorClass, primaryButtonClass, secondaryButtonClass, textButtonClass } from "@/components/ui";
import { addDevice, removeDevice, sendTestAlert, type PushState } from "./push-actions";

// "Get gate alerts on this phone" (Stage 10c-4). The phone asks "Allow notifications?" once;
// then the school's gate and absence alerts arrive as notifications, free of charge.

type Status = "checking" | "unsupported" | "iphone" | "not-ready" | "blocked" | "off" | "on";

const KEY = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY ?? "";

function keyBytes(base64url: string) {
  const base64 = (base64url + "=".repeat((4 - (base64url.length % 4)) % 4)).replace(/-/g, "+").replace(/_/g, "/");
  return Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
}

function isIphone() {
  const standalone =
    window.matchMedia("(display-mode: standalone)").matches || (navigator as { standalone?: boolean }).standalone === true;
  return /iPhone|iPad|iPod/i.test(navigator.userAgent) && !standalone;
}

async function registration() {
  return navigator.serviceWorker.register("/sw.js", { scope: "/" });
}

function asDevice(sub: PushSubscription) {
  const json = sub.toJSON();
  return { endpoint: sub.endpoint, p256dh: json.keys?.p256dh ?? "", auth: json.keys?.auth ?? "" };
}

export function PushCard() {
  const [status, setStatus] = useState<Status>("checking");
  const [busy, setBusy] = useState<"" | "on" | "off" | "test">("");
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    (async () => {
      let next: Status;
      if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) {
        next = isIphone() ? "iphone" : "unsupported";
      } else if (!KEY) {
        next = "not-ready";
      } else if (Notification.permission === "denied") {
        next = "blocked";
      } else {
        const sub = await (await registration()).pushManager.getSubscription().catch(() => null);
        next = sub && Notification.permission === "granted" ? "on" : "off";
        // Keep this phone's details up to date (quietly; nothing is logged when nothing changed).
        if (sub && next === "on") void addDevice(asDevice(sub));
      }
      if (live) setStatus(next);
    })();
    return () => {
      live = false;
    };
  }, []);

  async function run(kind: "on" | "off" | "test", action: () => Promise<PushState | Status>) {
    setError(null);
    setNote(null);
    setBusy(kind);
    try {
      const result = await action();
      if (typeof result === "string") setStatus(result);
      else if (result.error) setError(result.error);
      else if (result.done === "on") setStatus("on");
      else if (result.done === "off") setStatus("off");
      else if (result.done === "test") setNote("Test alert sent. It should arrive on this phone in a few seconds.");
    } catch {
      setError("That didn't work. Check your internet connection and try again.");
    } finally {
      setBusy("");
    }
  }

  const turnOn = () =>
    run("on", async () => {
      const permission = await Notification.requestPermission();
      if (permission !== "granted") return permission === "denied" ? "blocked" : "off";
      const reg = await registration();
      const sub =
        (await reg.pushManager.getSubscription()) ??
        (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(KEY) }));
      return addDevice(asDevice(sub));
    });

  const turnOff = () =>
    run("off", async () => {
      const sub = await (await registration()).pushManager.getSubscription();
      if (!sub) return "off";
      const result = await removeDevice(sub.endpoint);
      if (!result.error) await sub.unsubscribe().catch(() => undefined);
      return result;
    });

  const on = status === "on";
  return (
    <section aria-labelledby="push-title" className={`${cardClass} mt-4`}>
      <div className="flex items-start gap-3.5">
        <IconTile tone={on ? "brand" : "gold"}>
          <BellIcon />
        </IconTile>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <h2 id="push-title" className="text-heading font-bold">
              Gate alerts on this phone
            </h2>
            {(on || status === "off") && <Pill tone={on ? "brand" : "grey"}>{on ? "On" : "Off"}</Pill>}
          </div>
          <p className="mt-1 text-body text-ink-muted" aria-live="polite">
            {status === "checking" && "Checking this phone…"}
            {status === "off" && "Get a notification the moment your child arrives at school or leaves. It's free."}
            {on && "Alerts are on for this phone. You'll get a notification when your child arrives and leaves."}
            {status === "blocked" &&
              "Notifications are blocked for Wardwise on this phone. To allow them, tap the lock or ⓘ beside the web address, choose Notifications, then Allow. Then come back to this page."}
            {status === "iphone" &&
              "On iPhone, first add Wardwise to your home screen: tap Share, then Add to Home Screen. Open Wardwise from there and turn on alerts."}
            {status === "unsupported" &&
              "This browser can't show alerts. On Android, open Wardwise in Chrome. You'll still get messages by SMS."}
            {status === "not-ready" && "Alerts aren't ready on this site yet. You'll still get messages by SMS."}
          </p>

          {(status === "off" || on) && (
            <div className="mt-4 flex flex-wrap gap-2">
              {status === "off" && (
                <button type="button" className={`${primaryButtonClass} sm:w-auto`} onClick={turnOn} disabled={busy !== ""}>
                  {busy === "on" ? "Turning on…" : "Turn on alerts"}
                </button>
              )}
              {on && (
                <>
                  <button type="button" className={`${secondaryButtonClass} sm:w-auto`} onClick={() => run("test", sendTestAlert)} disabled={busy !== ""}>
                    {busy === "test" ? "Sending…" : "Send a test alert"}
                  </button>
                  <button type="button" className={textButtonClass} onClick={turnOff} disabled={busy !== ""}>
                    {busy === "off" ? "Turning off…" : "Turn off"}
                  </button>
                </>
              )}
            </div>
          )}
          {note && (
            <p role="status" className="mt-3 text-caption font-bold text-ink">
              {note}
            </p>
          )}
          {error && (
            <p role="alert" className={errorClass}>
              {error}
            </p>
          )}
        </div>
      </div>
    </section>
  );
}
