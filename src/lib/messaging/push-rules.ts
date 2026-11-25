import { isPracticeNumber } from "./sandbox";

// The rules for push alerts (Stage 10c-4), kept apart from the sender so they can be tested.
//
// Practice only (CLAUDE.md rule 5): a real push goes only to a parent whose phone number is a
// practice number (0800 000 ...), so in the demo only the owner's own phone gets one. Pretend
// phones (used by the automated tests) are "delivered" without any network call.

/** The pretend push service: addresses here never leave the computer. */
export const PRACTICE_PUSH = "https://push.practice.test/";

// The browsers' own push services (Chrome and Android, Firefox, Edge, Safari and iPhone).
const PUSH_SERVICES = [
  /^https:\/\/fcm\.googleapis\.com\//,
  /^https:\/\/updates\.push\.services\.mozilla\.com\//,
  /^https:\/\/[a-z0-9-]+\.notify\.windows\.com\//,
  /^https:\/\/web\.push\.apple\.com\//,
];

export type PushRoute = { route: "practice" | "real" } | { route: "refused"; error: string };

export function pushRoute(phone: string, endpoint: string): PushRoute {
  if (!isPracticeNumber(phone)) return { route: "refused", error: "Practice mode only sends to practice numbers (0800 000 ...)." };
  if (endpoint.startsWith(PRACTICE_PUSH)) return { route: "practice" };
  if (PUSH_SERVICES.some((p) => p.test(endpoint))) return { route: "real" };
  return { route: "refused", error: "That isn't a known push service." };
}

export type PushOutcome = { ok: true } | { ok: false; gone: boolean; error: string };

/** A pretend phone: ".../gone" was uninstalled, ".../fail" is switched off, anything else takes it. */
export function practicePush(endpoint: string): PushOutcome {
  if (endpoint.endsWith("/gone")) return { ok: false, gone: true, error: "Practice phone is gone (test address)." };
  if (endpoint.endsWith("/fail")) return { ok: false, gone: false, error: "Practice push failure (test address)." };
  return { ok: true };
}

/** Push services answer 404 or 410 when a phone has stopped alerts for good. */
export const isGone = (statusCode: number | undefined) => statusCode === 404 || statusCode === 410;

/**
 * What the phone shows: "Samdeb" as the title, the rest as the text. Messages start with the
 * school's short name ("Samdeb: Tobi arrived at school at 7:41 am."), as in the templates.
 */
export function alertPayload(body: string) {
  const at = body.indexOf(": ");
  const title = at > 0 && at <= 40 ? body.slice(0, at) : "Wardwise";
  const text = at > 0 && at <= 40 ? body.slice(at + 2) : body;
  return { title, body: text, url: "/home" };
}

/** A short, friendly name for the phone, from the browser's description of itself. */
export function deviceLabel(userAgent: string) {
  if (/iPhone|iPad/i.test(userAgent)) return "iPhone";
  if (/Android/i.test(userAgent)) return "Android phone";
  if (/Windows/i.test(userAgent)) return "Windows computer";
  if (/Macintosh/i.test(userAgent)) return "Mac";
  return "Phone";
}
