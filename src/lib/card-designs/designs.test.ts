// @vitest-environment node
// Step 10: every ID card design, front and back, with ordinary and awkward children. Each card is
// drawn with a pen that records every shape, then checked: the QR is big enough and scans back to
// the card's own code, nothing important sits near the cut edge, text is never tiny, and no two
// lines of text overlap.
import { readFile } from "node:fs/promises";
import fontkit from "@pdf-lib/fontkit";
import jsQR from "jsqr";
import { PDFDocument, type PDFFont } from "pdf-lib";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { CARD } from "../card-layout";
import { QUIET_ZONE, qrMatrix } from "../qr";
import { DESIGN_IDS, DESIGNS, houseColours } from ".";
import type { CardFace, FaceSchool, Pen, Role } from "./pen";

vi.mock("server-only", () => ({}));

type Op = { kind: "rect" | "circle" | "pattern" | "text" | "image" | "qr"; x: number; y: number; w: number; h: number; fill?: string; opacity?: number; role: Role; size?: number; text?: string; token?: string };

let fonts: { regular: PDFFont; bold: PDFFont };
beforeAll(async () => {
  const pdf = await PDFDocument.create();
  pdf.registerFontkit(fontkit);
  const load = (w: number) => readFile(new URL(`../card-fonts/atkinson-hyperlegible-latin-${w}-normal.woff`, import.meta.url));
  fonts = { regular: await pdf.embedFont(await load(400), { subset: true }), bold: await pdf.embedFont(await load(700), { subset: true }) };
});

const PT = 25.4 / 72; // mm per point

function recorder(width: number, height: number) {
  const ops: Op[] = [];
  const font = (bold?: boolean) => (bold ? fonts.bold : fonts.regular);
  const pen: Pen = {
    width,
    height,
    rect: (x, y, w, h, o) => ops.push({ kind: "rect", x, y, w, h, fill: o.fill, opacity: o.opacity, role: o.role ?? "content" }),
    circle: (cx, cy, r, o) => ops.push({ kind: "circle", x: cx - r, y: cy - r, w: 2 * r, h: 2 * r, fill: o.fill, opacity: o.opacity, role: o.role ?? "content" }),
    pattern: (x, y, w, h, o) => ops.push({ kind: "pattern", x, y, w, h, fill: o.colour, opacity: o.opacity, role: "decor" }),
    text: (s, x, y, o) => {
      const w = font(o.bold).widthOfTextAtSize(s, o.size) * PT;
      const ascent = o.size * PT * 0.72;
      const descent = o.size * PT * 0.22;
      ops.push({ kind: "text", x: o.align === "center" ? x - w / 2 : x, y: y - ascent, w, h: ascent + descent, fill: o.colour, role: "content", size: o.size, text: s });
    },
    image: (which, x, y, w, h, o = {}) => ops.push({ kind: "image", x, y, w, h, fill: "#808080", opacity: o.opacity, role: o.role ?? "content", text: which }),
    qr: (token, x, y, side) => ops.push({ kind: "qr", x, y, w: side, h: side, role: "content", token }),
    measure: (s, size, bold) => font(bold).widthOfTextAtSize(s, size) * PT,
    clean: (s, bold) => {
      const chars = new Set(font(bold).getCharacterSet());
      return [...s.normalize("NFD").replace(/\p{M}/gu, "")].map((c) => (chars.has(c.codePointAt(0)!) ? c : "?")).join("");
    },
  };
  return { pen, ops };
}

/** Paints the recorded shapes (in order) around the QR, 10 pixels per mm, and reads the QR back. */
function scan(ops: Op[], qr: Op) {
  const scale = 10;
  const margin = 2;
  const ox = qr.x - margin;
  const oy = qr.y - margin;
  const size = Math.round((qr.w + 2 * margin) * scale);
  const rgba = new Uint8ClampedArray(size * size * 4).fill(255);
  const paint = (x0: number, y0: number, w: number, h: number, hex: string, inside?: (px: number, py: number) => boolean) => {
    const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
    for (let py = Math.max(0, Math.floor((y0 - oy) * scale)); py < Math.min(size, Math.ceil((y0 + h - oy) * scale)); py++) {
      for (let px = Math.max(0, Math.floor((x0 - ox) * scale)); px < Math.min(size, Math.ceil((x0 + w - ox) * scale)); px++) {
        if (inside && !inside(ox + (px + 0.5) / scale, oy + (py + 0.5) / scale)) continue;
        const i = (py * size + px) * 4;
        rgba[i] = r;
        rgba[i + 1] = g;
        rgba[i + 2] = b;
      }
    }
  };
  for (const op of ops) {
    if ((op.opacity ?? 1) < 0.3 || op.kind === "pattern") continue;
    if (op.kind === "qr") {
      const m = qrMatrix(op.token!);
      const cell = op.w / (m.size + QUIET_ZONE * 2);
      paint(op.x, op.y, op.w, op.h, "#FFFFFF");
      for (let row = 0; row < m.size; row++)
        for (let col = 0; col < m.size; col++)
          if (m.isDark(col, row)) paint(op.x + (col + QUIET_ZONE) * cell, op.y + (row + QUIET_ZONE) * cell, cell, cell, "#000000");
    } else if (op.kind === "circle") {
      const cx = op.x + op.w / 2;
      const cy = op.y + op.h / 2;
      paint(op.x, op.y, op.w, op.h, op.fill ?? "#000000", (x, y) => (x - cx) ** 2 + (y - cy) ** 2 <= (op.w / 2) ** 2);
    } else if (op.fill) {
      paint(op.x, op.y, op.w, op.h, op.fill);
    }
  }
  return jsQR(rgba, size, size)?.data ?? null;
}

const overlap = (a: Op, b: Op) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

const SCHOOL: FaceSchool = {
  name: "Samdeb School",
  brand: "#065F46",
  tint: "#ECFDF5",
  motto: "Learning with purpose, growing with character.",
  houses: houseColours([], "#065F46"),
  hasLogo: true,
  address: "12 Demo Street, Ikotun, Lagos",
  phone: "+2348000000010",
  yearName: "2026/2027",
};
const PLAIN: FaceSchool = { ...SCHOOL, name: "The Very Long Name International Secondary School of Excellence, Ikotun", motto: null, hasLogo: false, yearName: null, address: null };

const KIDS: [string, CardFace][] = [
  ["an ordinary card", { token: "k3P9qXv2LmT8wR4nYb6Zp1", fullName: "Yusuf Adeyemi", admissionNo: "SAM/0007", classLabel: "JSS 3A", hasPhoto: true }],
  ["a long name with no photo", { token: "Mz5Rt8Yw2Kq7Jd3Hf9PaXq", fullName: "Oluwadamilare Babatunde-Okonkwo Adebáyọ̀ Chukwuemeka", admissionNo: "SAM/2026/00153-B", classLabel: "SS 1 Gold Science", hasPhoto: false }],
  ["one enormous word", { token: "Qe7Hs2Nd9Fp4Lz1Xc8VbW3", fullName: "Abcdefghijklmnopqrstuvwxyzabcdefghij", admissionNo: "X1", classLabel: null, hasPhoto: false }],
  ["a day pass", { token: "Dp4Kq9Lm2Wx7Zr5Tn8Hb3V", fullName: "Ifeoma Adeyemi", admissionNo: "SAM/0012", classLabel: "SS 2B", hasPhoto: true, dayPass: "Day pass: 30 November only" }],
];

describe.each(DESIGN_IDS)("The %s ID card", (id) => {
  const design = DESIGNS[id];
  const width = design.portrait ? CARD.height : CARD.width;
  const height = design.portrait ? CARD.width : CARD.height;

  describe.each([["Samdeb", SCHOOL] as const, ["a plain school", PLAIN] as const])("for %s", (_, school) => {
    it.each(KIDS)("front: %s", (_k, card) => {
      const { pen, ops } = recorder(width, height);
      design.front(pen, card, school);

      // One QR, at least 20 mm with its quiet zone, that scans back to this card's own code.
      const qrs = ops.filter((o) => o.kind === "qr");
      expect(qrs).toHaveLength(1);
      expect(qrs[0].w).toBeGreaterThanOrEqual(20);
      expect(scan(ops, qrs[0])).toBe(card.token);

      // Nothing important within 1.5 mm of the cut edge; never tiny text.
      for (const op of ops.filter((o) => o.role === "content")) {
        expect(op.x, `${op.kind} ${op.text ?? ""}`).toBeGreaterThanOrEqual(1.5);
        expect(op.y, `${op.kind} ${op.text ?? ""}`).toBeGreaterThanOrEqual(1.5);
        expect(op.x + op.w, `${op.kind} ${op.text ?? ""}`).toBeLessThanOrEqual(width - 1.5);
        expect(op.y + op.h, `${op.kind} ${op.text ?? ""}`).toBeLessThanOrEqual(height - 1.5);
      }
      const texts = ops.filter((o) => o.kind === "text");
      for (const t of texts) expect(t.size).toBeGreaterThanOrEqual(6);

      // No two lines of text overlap, and no text sits on the QR.
      for (let i = 0; i < texts.length; i++) {
        expect(overlap(texts[i], qrs[0]), texts[i].text).toBe(false);
        for (let j = i + 1; j < texts.length; j++) expect(overlap(texts[i], texts[j]), `${texts[i].text} / ${texts[j].text}`).toBe(false);
      }

      // The child's name is there (shortened with "…" only when it can't fit).
      const words = texts.map((t) => t.text).join(" ");
      expect(words).toContain(card.fullName.split(" ")[0].slice(0, 8));
      if (card.dayPass) expect(words).toContain("Day pass");
    });

    it.each([false, true])("back (day pass: %s)", (dayPass) => {
      const { pen, ops } = recorder(width, height);
      design.back(pen, school, dayPass);
      const texts = ops.filter((o) => o.kind === "text");
      expect(texts.map((t) => t.text).join(" ")).toContain("If found, please return to");
      for (const t of texts) {
        expect(t.size).toBeGreaterThanOrEqual(6);
        expect(t.x, t.text).toBeGreaterThanOrEqual(1.5);
        expect(t.y, t.text).toBeGreaterThanOrEqual(1.5);
        expect(t.x + t.w, t.text).toBeLessThanOrEqual(width - 1.5);
        expect(t.y + t.h, t.text).toBeLessThanOrEqual(height - 1.5);
      }
      for (let i = 0; i < texts.length; i++)
        for (let j = i + 1; j < texts.length; j++) expect(overlap(texts[i], texts[j]), `${texts[i].text} / ${texts[j].text}`).toBe(false);
    });
  });
});

describe("House colours on cards", () => {
  it("uses the school's own houses when it has two or more", () => {
    expect(houseColours([{ colour: "brand" }, { colour: "gold" }, { colour: "blue" }], "#065F46")).toEqual(["#065F46", "#F2A516", "#1E4FB8"]);
  });
  it("falls back to the school colour, gold, blue and red", () => {
    expect(houseColours([{ colour: "red" }], "#0A3D8F")).toEqual(["#0A3D8F", "#F2A516", "#1E4FB8", "#B42318"]);
    expect(houseColours(null, "#0A3D8F")).toHaveLength(4);
  });
});

describe("The printed PDF", () => {
  it.each(DESIGN_IDS)("prints %s on A4 sheets and at card size", async (id) => {
    const { buildCardsPdf } = await import("../id-card-pdf");
    const cards = Array.from({ length: 11 }, (_, i) => ({ token: `Tok${i}abcdefghijklmnopqrst`, fullName: `Child Number ${i}`, admissionNo: `SAM/${i}`, classLabel: "JSS 1A", photoJpeg: null }));
    const school = { ...SCHOOL, logoPng: null, design: id };
    const sheet = await PDFDocument.load(await buildCardsPdf(cards, school, "sheet"));
    // 10 landscape cards or 9 portrait cards per sheet; fronts then backs.
    expect(sheet.getPageCount()).toBe(4);
    expect(Math.round(sheet.getPage(0).getWidth())).toBe(595);
    const single = await PDFDocument.load(await buildCardsPdf(cards.slice(0, 1), school, "single"));
    expect(single.getPageCount()).toBe(2);
    const page = single.getPage(0);
    expect([Math.round(page.getWidth()), Math.round(page.getHeight())]).toEqual(DESIGNS[id].portrait ? [153, 243] : [243, 153]);
  }, 30_000);
});
