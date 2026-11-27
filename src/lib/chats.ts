// Chats between parents and the school (step 7): how a conversation reads on screen.

export type ChatLine = { id: string; mine: boolean; body: string; created_at: string; sender?: string };
export type ChatDay = { label: string; lines: ChatLine[] };

const LAGOS = "Africa/Lagos";
const dayKey = (iso: string) => new Intl.DateTimeFormat("en-CA", { timeZone: LAGOS }).format(new Date(iso));

/** "Today", "Yesterday", or "Wednesday, 25 November", as people in Lagos read the date. */
export function dayLabel(iso: string, now = new Date()) {
  const key = dayKey(iso);
  const today = dayKey(now.toISOString());
  const yesterday = dayKey(new Date(now.getTime() - 86_400_000).toISOString());
  if (key === today) return "Today";
  if (key === yesterday) return "Yesterday";
  return new Intl.DateTimeFormat("en-NG", { weekday: "long", day: "numeric", month: "long", timeZone: LAGOS }).format(new Date(iso));
}

/** "7:41 am", Lagos time. */
export const timeLabel = (iso: string) =>
  new Intl.DateTimeFormat("en-GB", { hour: "numeric", minute: "2-digit", hour12: true, timeZone: LAGOS })
    .format(new Date(iso))
    .replace(/\s?([ap])m$/i, " $1m")
    .toLowerCase();

/** Messages in order, grouped under a heading for each day. */
export function groupByDay(lines: ChatLine[], now = new Date()): ChatDay[] {
  const days: ChatDay[] = [];
  for (const line of [...lines].sort((a, b) => a.created_at.localeCompare(b.created_at))) {
    const label = dayLabel(line.created_at, now);
    const last = days[days.length - 1];
    if (last && last.label === label) last.lines.push(line);
    else days.push({ label, lines: [line] });
  }
  return days;
}

/** When a chat was last active, for the list: a time today, "Yesterday", or a short date. */
export function whenLabel(iso: string, now = new Date()) {
  const label = dayLabel(iso, now);
  if (label === "Today") return timeLabel(iso);
  if (label === "Yesterday") return label;
  return new Intl.DateTimeFormat("en-NG", { day: "numeric", month: "short", timeZone: LAGOS }).format(new Date(iso));
}

export const CHAT_MAX = 2000;
