// The practice sender (CLAUDE.md rule 5: messaging runs in sandbox mode with fake data only).
// It never makes a network call and never contacts a phone. It only "delivers" to practice
// numbers (0800 000 xxxx), and two kinds of practice number always fail, so retries and the
// SMS fallback can be seen and tested:
//   ending in 99: WhatsApp fails, SMS works
//   ending in 98: both fail

export type Channel = "whatsapp" | "sms";
export type Outcome = { ok: true; ref: string } | { ok: false; error: string };

/** +234 800 000 xxxx, the clearly fake numbers used for demo data. */
export const isPracticeNumber = (phone: string) => /^\+234800000\d{4}$/.test(phone);

export function sandboxSend(channel: Channel, to: string, body: string, id: string): Outcome {
  if (!isPracticeNumber(to)) return { ok: false, error: "Practice mode only sends to practice numbers (0800 000 ...)." };
  if (!body.trim()) return { ok: false, error: "The message is empty." };
  if (to.endsWith("98")) return { ok: false, error: `Practice ${channel === "sms" ? "SMS" : "WhatsApp"} failure (test number).` };
  if (to.endsWith("99") && channel === "whatsapp") return { ok: false, error: "Practice WhatsApp failure (test number)." };
  return { ok: true, ref: `practice-${channel}-${id.slice(0, 8)}` };
}

/** Only "sandbox" is allowed in this stage; anything else switches sending off. */
export const sendingAllowed = (mode: string | undefined) => (mode ?? "sandbox") === "sandbox";

/** One SMS holds 160 plain characters. */
export const smsParts = (text: string) => Math.max(1, Math.ceil(text.length / 160));

/** The same filling-in the database does, for the wording page's preview. */
export function fillTemplate(body: string, v: { school: string; first_name: string; time: string; class: string }) {
  return body
    .replaceAll("{school}", v.school)
    .replaceAll("{first_name}", v.first_name)
    .replaceAll("{time}", v.time)
    .replaceAll("{class}", v.class);
}
