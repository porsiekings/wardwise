// The gate screen's words, colours and sounds for each answer the database gives
// (DESIGN.md "Gate result states"). The database decides; this only says it clearly.

export type GateStudent = { id: string; name: string; class: string | null; photo_path: string | null; photo_url?: string };

export type GateState =
  | "not_ready"
  | "not_recognised"
  | "card_disabled"
  | "pass_expired"
  | "not_active"
  | "duplicate"
  | "confirm_reentry"
  | "checked_in"
  | "checked_out"
  // These two come from the screen, not the database: nothing was saved.
  | "not_saved"
  | "offline";

export type GateResult = {
  state: GateState;
  student?: GateStudent;
  method?: "camera" | "scanner" | "manual";
  at?: string;
  late?: boolean;
  left_early?: boolean;
  cleared?: boolean;
  cleared_reason?: string | null;
  reentry?: boolean;
  day_pass?: boolean;
  last_kind?: "in" | "out";
  last_at?: string;
  left_at?: string;
  blocked_at?: string;
  status?: string;
};

export type Tone = "green" | "amber" | "red" | "dark";
export type Sound = "ok" | "warn" | "error";

export type ResultView = {
  tone: Tone;
  headline: string;
  detail?: string;
  /** Short tags beside the name: Late, Manual, Day pass, Back in. */
  tags: { label: string; warn?: boolean }[];
  /** An amber note under a green result (early dismissal). */
  note?: { text: string; warn: boolean };
  sound: Sound;
  /** Green results clear themselves after a few seconds; problems wait for the officer. */
  autoClear: boolean;
};

const clock = new Intl.DateTimeFormat("en-GB", { timeZone: "Africa/Lagos", hour: "numeric", minute: "2-digit", hour12: true });
const day = new Intl.DateTimeFormat("en-NG", { timeZone: "Africa/Lagos", day: "numeric", month: "long" });

/** "2026-11-01T07:05:00Z" -> "8:05 am". */
export const timeOf = (iso?: string) => (iso ? clock.format(new Date(iso)).replace(/\s?([ap])\.?m\.?/i, " $1m") : "");

const STATUS: Record<string, string> = { graduated: "graduated", withdrawn: "withdrawn", transferred: "transferred" };

export function viewOf(r: GateResult): ResultView {
  switch (r.state) {
    case "checked_in":
    case "checked_out": {
      const tags: ResultView["tags"] = [];
      if (r.late) tags.push({ label: "Late", warn: true });
      if (r.method === "manual") tags.push({ label: "Manual" });
      if (r.day_pass) tags.push({ label: "Day pass" });
      if (r.reentry) tags.push({ label: "Back in" });
      let note: ResultView["note"];
      if (r.state === "checked_out" && r.left_early) {
        note = r.cleared
          ? { text: `Cleared to leave early${r.cleared_reason ? `: ${r.cleared_reason}` : ""}`, warn: false }
          : { text: "Leaving before closing time. The office hasn't cleared this.", warn: true };
      }
      return {
        tone: "green",
        headline: r.state === "checked_in" ? "Checked in" : "Checked out",
        detail: timeOf(r.at),
        tags,
        note,
        sound: r.late || note?.warn ? "warn" : "ok",
        autoClear: !note?.warn,
      };
    }
    case "confirm_reentry":
      return {
        tone: "amber",
        headline: "Already left: coming back in?",
        detail: r.left_at ? `Checked out at ${timeOf(r.left_at)}.` : undefined,
        tags: [],
        sound: "warn",
        autoClear: false,
      };
    case "not_recognised":
      return {
        tone: "red",
        headline: "Card not recognised",
        detail: "This isn't one of this school's cards. Ask the student's name and use Search.",
        tags: [],
        sound: "error",
        autoClear: false,
      };
    case "card_disabled":
      return {
        tone: "red",
        headline: "Card disabled",
        detail: "This card has been blocked. Use Search to let the student in, and send them to the office for a new card.",
        tags: [],
        sound: "error",
        autoClear: false,
      };
    case "pass_expired":
      return {
        tone: "red",
        headline: "Day pass expired",
        detail: "A day pass works only on the day it was printed. Use Search to let the student in.",
        tags: [],
        sound: "error",
        autoClear: false,
      };
    case "not_active":
      return {
        tone: "red",
        headline: "Student not active",
        detail: `School records say this student has ${STATUS[r.status ?? ""] ?? "left"}. Ask the office before letting them in.`,
        tags: [],
        sound: "error",
        autoClear: false,
      };
    case "duplicate":
      return {
        tone: "red",
        headline: "Already scanned",
        detail: `${r.last_kind === "out" ? "Checked out" : "Checked in"} at ${timeOf(r.last_at)}. Nothing new was recorded.`,
        tags: [],
        sound: "error",
        autoClear: false,
      };
    case "not_saved":
      return {
        tone: "red",
        headline: "Not saved",
        detail: "This scan wasn't recorded. Scan the card again.",
        tags: [],
        sound: "error",
        autoClear: false,
      };
    case "offline":
      return {
        tone: "dark",
        headline: "No internet",
        detail: "Scans can't be saved until the connection comes back. Nothing has been recorded.",
        tags: [],
        sound: "error",
        autoClear: false,
      };
    case "not_ready":
      return {
        tone: "red",
        headline: "The gate isn't set up yet",
        detail: "The school's start, late and closing times must be set first. Ask a school admin.",
        tags: [],
        sound: "error",
        autoClear: false,
      };
  }
}

/** "1 November": for day passes and dates on the gate. */
export const dayOf = (iso: string) => day.format(new Date(`${iso}T12:00:00Z`));

/**
 * A handheld scanner "types" the code very fast and presses Enter (FR-5.2). This collects
 * those keys from anywhere on the page. A pause of more than 1.5 seconds starts afresh,
 * so stray key presses never join onto a scan.
 */
export class ScannerBuffer {
  private chars = "";
  private last = 0;

  /** Feed one key; returns the code when Enter completes one, otherwise null. */
  push(key: string, now: number): string | null {
    if (now - this.last > 1500) this.chars = "";
    this.last = now;
    if (key === "Enter") {
      const code = this.chars.trim();
      this.chars = "";
      return code.length >= 8 ? code : null;
    }
    if (key.length === 1) this.chars += key;
    return null;
  }

  clear() {
    this.chars = "";
  }
}
