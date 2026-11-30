// The four ID card designs (step 10) draw with a "pen": a small set of shapes measured in
// millimetres from the card's top-left corner. The PDF uses a pen that draws with pdf-lib; the
// tests use one that records every shape, so they can check sizes, edges and that the QR scans.

export type Role = "content" | "decor";

export type Paint = { fill?: string; opacity?: number; stroke?: string; strokeWidth?: number; role?: Role };

export interface Pen {
  /** The card's size in mm (85.6 x 54, or 54 x 85.6 for Portrait). */
  readonly width: number;
  readonly height: number;
  rect(x: number, y: number, w: number, h: number, o: Paint & { radius?: number }): void;
  circle(cx: number, cy: number, r: number, o: Paint): void;
  /** Faint diagonal lines across a box (decoration only). */
  pattern(x: number, y: number, w: number, h: number, o: { colour: string; opacity: number }): void;
  /** One line of text. y is the baseline; for align "center", x is the middle. */
  text(s: string, x: number, y: number, o: { size: number; bold?: boolean; colour: string; align?: "left" | "center" }): void;
  /** The child's photo (cover, cropped) or the school's logo (contain), optionally rounded or round. */
  image(which: "photo" | "logo", x: number, y: number, w: number, h: number, o?: { radius?: number; round?: boolean; opacity?: number; role?: Role }): void;
  /** The QR, including its white quiet zone, as a square of the given side. */
  qr(token: string, x: number, y: number, side: number): void;
  /** Width of text in mm. */
  measure(s: string, size: number, bold?: boolean): number;
  /** Text the font can draw (accents fall back to the plain letter). */
  clean(s: string, bold?: boolean): string;
}

export type DesignId = "classic" | "portrait" | "crest" | "stripes";
export const DESIGN_IDS: DesignId[] = ["classic", "portrait", "crest", "stripes"];
export const isDesignId = (v: unknown): v is DesignId => typeof v === "string" && (DESIGN_IDS as string[]).includes(v);

/** What a design needs to know to draw one card. */
export type CardFace = {
  token: string;
  fullName: string;
  admissionNo: string;
  classLabel: string | null;
  hasPhoto: boolean;
  /** "Day pass: Mon 30 Nov only" on a one-day pass; such cards are drawn dark, never in the school colour. */
  dayPass?: string;
};

export type FaceSchool = {
  name: string;
  brand: string;
  tint: string;
  motto: string | null;
  /** House colours as #rrggbb, at least two. */
  houses: string[];
  hasLogo: boolean;
  address: string | null;
  phone: string | null;
  yearName: string | null;
};

export type Design = {
  id: DesignId;
  name: string;
  about: string;
  portrait: boolean;
  front: (pen: Pen, card: CardFace, school: FaceSchool) => void;
  back: (pen: Pen, school: FaceSchool, dayPass: boolean) => void;
};

export const INK = "#13202F";
export const MUTED = "#4B5866";
export const WHITE = "#FFFFFF";
export const GOLD = "#F2A516";
export const LINE = "#D6DDE5";

/** Splits text into lines that fit, ending with "…" if it doesn't all fit. */
export function wrap(pen: Pen, text: string, size: number, bold: boolean, maxWidth: number, maxLines: number): string[] {
  // Words, with double-barrelled names split after the hyphen (Babatunde- / Okonkwo) if needed.
  const parts = pen
    .clean(text, bold)
    .split(/\s+/)
    .filter(Boolean)
    .flatMap((word) => word.split(/(?<=-)(?=.)/).map((piece, i) => ({ piece, glue: i === 0 ? " " : "" })));
  const fits = (s: string) => pen.measure(s, size, bold) <= maxWidth;
  const lines: string[] = [];
  let line = "";
  for (const { piece, glue } of parts) {
    const next = line ? `${line}${glue}${piece}` : piece;
    if (fits(next)) line = next;
    else {
      if (line) lines.push(line);
      line = piece;
    }
  }
  if (line) lines.push(line);
  const shorten = (s: string) => {
    let t = s;
    while (t.length > 1 && !fits(`${t}…`)) t = t.slice(0, -1);
    return `${t.trimEnd()}…`;
  };
  // A single very long word is shortened to fit, and a name too long for its lines ends with "…".
  const kept = lines.slice(0, maxLines).map((l) => (fits(l) ? l : shorten(l)));
  if (lines.length > maxLines && !kept[maxLines - 1].endsWith("…")) kept[maxLines - 1] = shorten(kept[maxLines - 1]);
  return kept;
}

/** One line, shortened with "…" if needed. */
export const fit = (pen: Pen, text: string, size: number, bold: boolean, maxWidth: number) => wrap(pen, text, size, bold, maxWidth, 1)[0] ?? "";

export function initialsOf(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => w[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();
}

/** The photo, or the child's initials on the school's tint until a photo is added. */
export function photoOrInitials(pen: Pen, card: CardFace, school: FaceSchool, x: number, y: number, w: number, h: number, o: { radius?: number; round?: boolean }) {
  if (card.hasPhoto) {
    pen.image("photo", x, y, w, h, o);
    return;
  }
  if (o.round) pen.circle(x + w / 2, y + h / 2, w / 2, { fill: school.tint });
  else pen.rect(x, y, w, h, { fill: school.tint, radius: o.radius });
  const size = Math.min(20, w * 0.85);
  const text = pen.clean(initialsOf(card.fullName) || "?", true);
  pen.text(text, x + w / 2, y + h / 2 + size * 0.125, { size, bold: true, colour: INK, align: "center" });
}

/** Equal bands of the house colours, side by side or top to bottom. */
export function houseBands(pen: Pen, houses: string[], x: number, y: number, w: number, h: number, across: boolean) {
  houses.forEach((colour, i) => {
    const n = houses.length;
    if (across) pen.rect(x + (w / n) * i, y, w / n + 0.05, h, { fill: colour, role: "decor" });
    else pen.rect(x, y + (h / n) * i, w, h / n + 0.05, { fill: colour, role: "decor" });
  });
}

/** The colour of a day pass: dark, so it can't be mistaken for a lasting card. */
export const bandColour = (school: FaceSchool, dayPass: boolean) => (dayPass ? INK : school.brand);
