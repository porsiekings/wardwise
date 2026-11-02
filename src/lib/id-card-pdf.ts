import "server-only";
import { readFile } from "node:fs/promises";
import fontkit from "@pdf-lib/fontkit";
import { PDFDocument, rgb, type PDFFont, type PDFImage, type PDFPage } from "pdf-lib";
import { backSlot, CARD, CARDS_PER_SHEET, MM, pages, sheetSlots, A4 } from "./card-layout";
import { formatPhone } from "./login-id";
import { QUIET_ZONE, qrMatrix } from "./qr";
import { initials } from "./students";

// Print-ready ID cards (FR-4.1, FR-4.3). The QR holds only the card's random token (FR-4.2).
// Nothing here is stored: the PDF is made fresh for each download.

export type CardData = {
  token: string;
  fullName: string;
  admissionNo: string;
  classLabel: string | null;
  photoJpeg: Uint8Array | null;
  /** A one-day pass (FR-4.5): printed with a dark band and "Day pass" plus its date instead of "Student". */
  dayPass?: string;
};

export type CardSchool = {
  name: string;
  brand: string;
  tint: string;
  logoPng: Uint8Array | null;
  address: string | null;
  phone: string | null;
  yearName: string | null;
};

export type CardFormat = "sheet" | "single";

const INK = rgb(0x13 / 255, 0x20 / 255, 0x2f / 255);
const MUTED = rgb(0x4b / 255, 0x58 / 255, 0x66 / 255);
const CUT_LINE = rgb(0xb8 / 255, 0xc0 / 255, 0xca / 255);
const WHITE = rgb(1, 1, 1);
const hex = (h: string) => rgb(parseInt(h.slice(1, 3), 16) / 255, parseInt(h.slice(3, 5), 16) / 255, parseInt(h.slice(5, 7), 16) / 255);

type Fonts = { regular: PDFFont; bold: PDFFont };

async function loadFonts(pdf: PDFDocument): Promise<Fonts> {
  pdf.registerFontkit(fontkit);
  const [regular, bold] = await Promise.all([
    readFile(new URL("./card-fonts/atkinson-hyperlegible-latin-400-normal.woff", import.meta.url)),
    readFile(new URL("./card-fonts/atkinson-hyperlegible-latin-700-normal.woff", import.meta.url)),
  ]);
  return {
    regular: await pdf.embedFont(regular, { subset: true }),
    bold: await pdf.embedFont(bold, { subset: true }),
  };
}

/** Text the font can draw: accents fall back to their plain letter (Adébáyọ̀ -> Adebayo). */
function printable(text: string, font: PDFFont) {
  const chars = new Set(font.getCharacterSet());
  return [...text.normalize("NFD").replace(/\p{M}/gu, "")]
    .map((c) => (chars.has(c.codePointAt(0)!) ? c : "?"))
    .join("");
}

/** Splits text into lines that fit, ending with "…" if it doesn't all fit. */
function wrap(text: string, font: PDFFont, size: number, maxWidth: number, maxLines: number) {
  const words = printable(text, font).split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let line = "";
  for (const word of words) {
    const next = line ? `${line} ${word}` : word;
    if (font.widthOfTextAtSize(next, size) <= maxWidth) {
      line = next;
    } else {
      if (line) lines.push(line);
      line = word;
    }
  }
  if (line) lines.push(line);
  if (lines.length > maxLines) {
    const kept = lines.slice(0, maxLines);
    let last = kept[maxLines - 1];
    while (last && font.widthOfTextAtSize(`${last}…`, size) > maxWidth) last = last.slice(0, -1);
    kept[maxLines - 1] = `${last}…`;
    return kept;
  }
  // A single very long word is shortened to fit.
  return lines.map((l) => {
    let s = l;
    while (font.widthOfTextAtSize(s, size) > maxWidth && s.length > 1) s = s.slice(0, -1);
    return s === l ? l : `${s.slice(0, -1)}…`;
  });
}

function drawQr(page: PDFPage, token: string, x: number, y: number, side: number) {
  const m = qrMatrix(token);
  const total = m.size + QUIET_ZONE * 2;
  const cell = side / total;
  page.drawRectangle({ x, y, width: side, height: side, color: WHITE });
  for (let row = 0; row < m.size; row++) {
    for (let col = 0; col < m.size; col++) {
      if (!m.isDark(col, row)) continue;
      page.drawRectangle({
        x: x + (col + QUIET_ZONE) * cell,
        // Row 0 is the top of the code; PDF y grows upwards.
        y: y + side - (row + QUIET_ZONE + 1) * cell,
        // A hair wider than the module, so neighbouring squares join without white seams.
        width: cell + 0.05,
        height: cell + 0.05,
        color: rgb(0, 0, 0),
      });
    }
  }
}

type Assets = { fonts: Fonts; logo: PDFImage | null; school: CardSchool };

/** The front of one card, with its bottom-left corner at (x, y) mm. */
function drawFront(page: PDFPage, card: CardData, photo: PDFImage | null, at: { x: number; y: number }, a: Assets) {
  const { fonts, logo, school } = a;
  const X = (mm: number) => (at.x + mm) * MM;
  const Y = (mm: number) => (at.y + mm) * MM;
  // A day pass has a dark band, so it can't be mistaken for a lasting card.
  const brand = card.dayPass ? INK : hex(school.brand);

  page.drawRectangle({ x: X(0), y: Y(0), width: CARD.width * MM, height: CARD.height * MM, color: WHITE });

  // The school's colour band, with logo and name (white on brand: checked at 4.5:1 in Stage 1).
  page.drawRectangle({ x: X(0), y: Y(41), width: CARD.width * MM, height: 13 * MM, color: brand });
  let nameX = 4;
  if (logo) {
    const box = 9;
    const scale = Math.min(box / logo.width, box / logo.height);
    page.drawRectangle({ x: X(3.5), y: Y(43), width: box * MM, height: box * MM, color: WHITE });
    page.drawImage(logo, {
      x: X(3.5 + (box - logo.width * scale) / 2),
      y: Y(43 + (box - logo.height * scale) / 2),
      width: logo.width * scale * MM,
      height: logo.height * scale * MM,
    });
    nameX = 14.5;
  }
  const nameLines = wrap(school.name, fonts.bold, 9, (CARD.width - nameX - 3) * MM, 2);
  const nameTop = nameLines.length === 1 ? 46.4 : 48.3;
  nameLines.forEach((line, i) =>
    page.drawText(line, { x: X(nameX), y: Y(nameTop - i * 3.9), size: 9, font: fonts.bold, color: WHITE }),
  );

  // Photo, or initials on the school's tint until a photo is added.
  if (photo) {
    page.drawImage(photo, { x: X(4), y: Y(7), width: 20 * MM, height: 25 * MM });
  } else {
    page.drawRectangle({ x: X(4), y: Y(7), width: 20 * MM, height: 25 * MM, color: hex(school.tint) });
    const text = printable(initials(card.fullName) || "?", fonts.bold);
    const size = 20;
    const w = fonts.bold.widthOfTextAtSize(text, size);
    page.drawText(text, { x: X(14) - w / 2, y: Y(17.2), size, font: fonts.bold, color: INK });
  }
  page.drawRectangle({ x: X(4), y: Y(7), width: 20 * MM, height: 25 * MM, borderColor: CUT_LINE, borderWidth: 0.4 });

  // Name, class and admission number.
  const textX = 27;
  const textWidth = (52 - textX - 1) * MM;
  page.drawText(card.dayPass ? printable(card.dayPass, fonts.bold) : "Student", {
    x: X(textX),
    y: Y(35.5),
    size: 6.5,
    font: card.dayPass ? fonts.bold : fonts.regular,
    color: card.dayPass ? INK : MUTED,
  });
  const lines = wrap(card.fullName, fonts.bold, 9.5, textWidth, 3);
  lines.forEach((line, i) => page.drawText(line, { x: X(textX), y: Y(31.5 - i * 4), size: 9.5, font: fonts.bold, color: INK }));
  const below = 31.5 - lines.length * 4 - 1.5;
  page.drawText(printable(card.classLabel ?? "", fonts.bold), { x: X(textX), y: Y(below), size: 8.5, font: fonts.bold, color: INK });
  page.drawText(printable(card.admissionNo, fonts.regular), { x: X(textX), y: Y(below - 4), size: 7.5, font: fonts.regular, color: MUTED });

  // The QR: about 1 mm per square, so a low-cost phone camera reads it quickly at the gate.
  drawQr(page, card.token, X(52.6), Y(4.5), 31 * MM);
}

/** The back of one card: where to return it if found. */
function drawBack(page: PDFPage, at: { x: number; y: number }, a: Assets) {
  const { fonts, school } = a;
  const X = (mm: number) => (at.x + mm) * MM;
  const Y = (mm: number) => (at.y + mm) * MM;
  const centre = (text: string, y: number, size: number, font: PDFFont, color = INK) => {
    const t = printable(text, font);
    page.drawText(t, { x: X(CARD.width / 2) - font.widthOfTextAtSize(t, size) / 2, y: Y(y), size, font, color });
  };

  page.drawRectangle({ x: X(0), y: Y(0), width: CARD.width * MM, height: CARD.height * MM, color: WHITE });
  page.drawRectangle({ x: X(0), y: Y(51), width: CARD.width * MM, height: 3 * MM, color: hex(school.brand) });

  centre("If found, please return to", 43, 7.5, fonts.regular, MUTED);
  const nameLines = wrap(school.name, fonts.bold, 10.5, (CARD.width - 10) * MM, 2);
  let y = 37.5;
  for (const line of nameLines) {
    centre(line, y, 10.5, fonts.bold);
    y -= 4.6;
  }
  if (school.address) {
    for (const line of wrap(school.address, fonts.regular, 8, (CARD.width - 10) * MM, 2)) {
      centre(line, y, 8, fonts.regular);
      y -= 3.8;
    }
  }
  if (school.phone) centre(formatPhone(school.phone), y - 1, 9, fonts.bold);

  if (school.yearName) centre(`School year ${school.yearName}`, 8, 7, fonts.regular, MUTED);
  centre("Show this card at the gate every day.", 4.2, 7, fonts.regular, MUTED);
}

function cutLine(page: PDFPage, at: { x: number; y: number }) {
  page.drawRectangle({
    x: at.x * MM,
    y: at.y * MM,
    width: CARD.width * MM,
    height: CARD.height * MM,
    borderColor: CUT_LINE,
    borderWidth: 0.35,
  });
}

/**
 * The PDF: A4 sheets of 10 (fronts, then backs arranged for two-sided printing) or one card
 * per page at real card size (front, then back) for a plastic card printer.
 */
export async function buildCardsPdf(cards: CardData[], school: CardSchool, format: CardFormat) {
  const pdf = await PDFDocument.create();
  pdf.setTitle(`${school.name}: student ID cards`);
  pdf.setCreator("Wardwise");
  const fonts = await loadFonts(pdf);
  const logo = school.logoPng ? await pdf.embedPng(school.logoPng) : null;
  const assets: Assets = { fonts, logo, school };
  const photos = await Promise.all(cards.map((c) => (c.photoJpeg ? pdf.embedJpg(c.photoJpeg) : null)));

  if (format === "single") {
    cards.forEach((card, i) => {
      const front = pdf.addPage([CARD.width * MM, CARD.height * MM]);
      drawFront(front, card, photos[i], { x: 0, y: 0 }, assets);
      const back = pdf.addPage([CARD.width * MM, CARD.height * MM]);
      drawBack(back, { x: 0, y: 0 }, assets);
    });
  } else {
    const { slots } = sheetSlots();
    pages(cards.map((c, i) => ({ c, photo: photos[i] })), CARDS_PER_SHEET).forEach((sheet) => {
      const front = pdf.addPage([A4.width * MM, A4.height * MM]);
      sheet.forEach(({ c, photo }, i) => {
        drawFront(front, c, photo, slots[i], assets);
        cutLine(front, slots[i]);
      });
      const back = pdf.addPage([A4.width * MM, A4.height * MM]);
      sheet.forEach((_, i) => {
        drawBack(back, backSlot(i), assets);
        cutLine(back, backSlot(i));
      });
    });
  }
  return pdf.save();
}
