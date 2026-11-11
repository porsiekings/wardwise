// The words on the Today dashboard and the parent's home (Stage 9). The database counts;
// this only says it plainly.
import { timeOf } from "./gate";

/** "Last scan 2 minutes ago at Main gate", or a plain sentence when there's been none. */
export function lastScanText(at: string | null, gate: string | null, now: Date, today: string, tz = "Africa/Lagos") {
  if (!at) return "No scans yet.";
  const when = new Date(at);
  const sameDay = when.toLocaleDateString("en-CA", { timeZone: tz }) === today;
  if (!sameDay) return "No scans yet today.";
  const minutes = Math.max(0, Math.round((now.getTime() - when.getTime()) / 60000));
  const ago = minutes < 1 ? "just now" : minutes === 1 ? "1 minute ago" : minutes < 60 ? `${minutes} minutes ago` : `at ${timeOf(at)}`;
  return `Last scan ${ago}${gate ? ` at ${gate}` : ""}.`;
}

/** What happened to today's absence alerts. */
export function absenceText(o: {
  school_day: boolean;
  absence_auto: boolean;
  absence_at: string | null;
  absence_sent_count: number | null;
  absence_sent_at: string | null;
}) {
  if (!o.school_day) return "Not a school day: no absence alerts.";
  if (o.absence_sent_at) {
    const n = o.absence_sent_count ?? 0;
    return n === 0
      ? `Checked at ${timeOf(o.absence_sent_at)}: everyone was in or excused.`
      : `Sent at ${timeOf(o.absence_sent_at)} for ${n} ${n === 1 ? "student" : "students"}.`;
  }
  const at = (o.absence_at ?? "09:00").slice(0, 5).replace(/^0/, "");
  return o.absence_auto ? `Go out automatically at ${at}.` : "Not sent yet today. Send them from Today at the gate.";
}

export type FamilyState = "in" | "out" | "none" | "no_school";

/** "In school since 7:42 am (late)", "Went home at 3:34 pm", "Not in yet", "No school today". */
export function familyStatusText(state: FamilyState, firstIn: string | null, lastOut: string | null, late: boolean) {
  if (state === "in") return `In school since ${timeOf(firstIn ?? undefined)}${late ? " (late)" : ""}`;
  if (state === "out") return `Went home at ${timeOf(lastOut ?? undefined)}`;
  if (state === "no_school") return "No school today";
  return "Not in yet today";
}
