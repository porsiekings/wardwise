// The editable homepage sections of the Version 4 design, and their rules.
// The editor checks every field with these before saving; the public pages trust
// only what passes. The database also caps how many items each list can have.

export type Print = { path: string; caption: string };
export type DayItem = { time: string; label: string; title: string; text: string; path: string | null };
export type House = { name: string; value: string; colour: HouseColour; points: number | null };
export type LifeItem = { tab: string; title: string; text: string; facts: string[]; path: string | null };
export type Quote = { text: string; who: string };

export type Sections = { prints: Print[]; day: DayItem[]; houses: House[]; life: LifeItem[]; quotes: Quote[] };
export type SectionKey = keyof Sections;

export const LIMITS: Record<SectionKey, number> = { prints: 4, day: 6, houses: 4, life: 4, quotes: 6 };

/**
 * House colours a school can pick. Each comes with the text colour that is readable on it
 * (at least 4.5:1), so a school can't choose an unreadable combination.
 */
export const HOUSE_COLOURS = {
  brand: { label: "The school's colour", fill: "var(--color-brand)", text: "#FFFFFF" },
  gold: { label: "Gold", fill: "#F2A516", text: "#13202F" },
  blue: { label: "Blue", fill: "#1E4FB8", text: "#FFFFFF" },
  red: { label: "Red", fill: "#B42318", text: "#FFFFFF" },
  green: { label: "Green", fill: "#1B7F44", text: "#FFFFFF" },
  purple: { label: "Purple", fill: "#6D28D9", text: "#FFFFFF" },
  orange: { label: "Orange", fill: "#C2410C", text: "#FFFFFF" },
  black: { label: "Black", fill: "#13202F", text: "#FFFFFF" },
} as const;
export type HouseColour = keyof typeof HOUSE_COLOURS;
export const isHouseColour = (v: string): v is HouseColour => v in HOUSE_COLOURS;

/** Four fixed accents used around the design (prints' tape, steps); the first is the school's colour. */
export const ACCENTS = [HOUSE_COLOURS.brand, HOUSE_COLOURS.gold, HOUSE_COLOURS.blue, HOUSE_COLOURS.red];

export const EMPTY_SECTIONS: Sections = { prints: [], day: [], houses: [], life: [], quotes: [] };

type Result<T> = { ok: true; items: T[] } | { ok: false; errors: string[] };

const text = (v: unknown) => (typeof v === "string" ? v.trim() : "");
const between = (v: string, min: number, max: number) => v.length >= min && v.length <= max;
const photoPath = (v: unknown) => {
  const p = text(v);
  return p === "" ? null : /^[0-9a-f-]{36}\/[a-z]+\/[A-Za-z0-9._-]+$/.test(p) ? p : undefined;
};

/** Checks one section's items, as sent by the editor. Returns plain-English problems. */
export function checkSection(key: SectionKey, raw: unknown): Result<unknown> {
  if (!Array.isArray(raw)) return { ok: false, errors: ["Something went wrong reading the form. Please try again."] };
  if (raw.length > LIMITS[key]) return { ok: false, errors: [`You can have up to ${LIMITS[key]} items here.`] };
  const errors: string[] = [];
  const items = raw.map((r: Record<string, unknown>, i) => {
    const n = i + 1;
    if (key === "prints") {
      const path = photoPath(r.path);
      const caption = text(r.caption);
      if (!path) errors.push(`Photo ${n}: add a photo.`);
      if (!between(caption, 2, 60)) errors.push(`Photo ${n}: write a short caption (2 to 60 characters).`);
      return { path, caption };
    }
    if (key === "day") {
      const item = { time: text(r.time), label: text(r.label), title: text(r.title), text: text(r.text), path: photoPath(r.path) ?? null };
      if (!/^([1-9]|1[0-2]):[0-5][0-9]$/.test(item.time)) errors.push(`Moment ${n}: write the time like 7:30.`);
      if (!between(item.label, 2, 14)) errors.push(`Moment ${n}: give it a one-word name, like Arrive (up to 14 characters).`);
      if (!between(item.title, 2, 60)) errors.push(`Moment ${n}: write a short title (up to 60 characters).`);
      if (!between(item.text, 2, 200)) errors.push(`Moment ${n}: describe it in a sentence or two (up to 200 characters).`);
      return item;
    }
    if (key === "houses") {
      const colour = text(r.colour);
      // From the form points arrive as text; once saved they come back as numbers.
      const pointsText = typeof r.points === "number" ? String(r.points) : text(r.points);
      const points = pointsText === "" ? null : Number(pointsText);
      const item = { name: text(r.name), value: text(r.value), colour, points };
      if (!between(item.name, 2, 24)) errors.push(`House ${n}: give it a name (up to 24 characters).`);
      if (item.value.length > 24) errors.push(`House ${n}: keep its value to one or two words.`);
      if (!isHouseColour(colour)) errors.push(`House ${n}: choose a colour.`);
      if (points !== null && (!Number.isInteger(points) || points < 0 || points > 99999)) {
        errors.push(`House ${n}: points must be a whole number, or leave it empty.`);
      }
      return item;
    }
    if (key === "life") {
      const facts = (Array.isArray(r.facts) ? r.facts : []).map(text).filter(Boolean);
      const item = { tab: text(r.tab), title: text(r.title), text: text(r.text), facts, path: photoPath(r.path) ?? null };
      if (!between(item.tab, 2, 20)) errors.push(`Tab ${n}: give the tab a short name (up to 20 characters).`);
      if (!between(item.title, 2, 60)) errors.push(`Tab ${n}: write a title (up to 60 characters).`);
      if (!between(item.text, 2, 300)) errors.push(`Tab ${n}: describe it (up to 300 characters).`);
      if (facts.length > 3 || facts.some((f) => f.length > 60)) errors.push(`Tab ${n}: up to 3 short points (60 characters each).`);
      return item;
    }
    const item = { text: text(r.text), who: text(r.who) };
    if (!between(item.text, 10, 220)) errors.push(`Quote ${n}: write the quote (10 to 220 characters).`);
    if (!between(item.who, 2, 60)) errors.push(`Quote ${n}: say who said it, for example "Parent of a JSS 2 student".`);
    return item;
  });
  return errors.length ? { ok: false, errors } : { ok: true, items };
}

/** Reads stored sections defensively: anything malformed is left out rather than shown. */
export function readSections(row: Partial<Record<SectionKey, unknown>> | null): Sections {
  const out = { ...EMPTY_SECTIONS };
  for (const key of Object.keys(LIMITS) as SectionKey[]) {
    const checked = checkSection(key, row?.[key] ?? []);
    (out[key] as unknown[]) = checked.ok ? checked.items : [];
  }
  return out;
}
