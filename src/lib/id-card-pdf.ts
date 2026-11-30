import "server-only";
import { readFile } from "node:fs/promises";
import fontkit from "@pdf-lib/fontkit";
import { PDFDocument, rgb, type PDFPage } from "pdf-lib";
import { DESIGNS, type DesignId } from "./card-designs";
import { pdfPen, type Fonts } from "./card-designs/pdf-pen";
import { A4, backSlot, CARD, cardsPerSheet, MM, pages, sheetSlots } from "./card-layout";

// Print-ready ID cards (FR-4.1, FR-4.3) in the school's chosen design (step 10). The QR holds
// only the card's random token (FR-4.2). Nothing here is stored: the PDF is made fresh for each download.

export type CardData = {
  token: string;
  fullName: string;
  admissionNo: string;
  classLabel: string | null;
  photoJpeg: Uint8Array | null;
  /** A one-day pass (FR-4.5): printed dark, with "Day pass" and its date. */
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
  motto: string | null;
  /** House colours as #rrggbb (see houseColours in card-designs). */
  houses: string[];
  design: DesignId;
};

export type CardFormat = "sheet" | "single";

const CUT_LINE = rgb(0xb8 / 255, 0xc0 / 255, 0xca / 255);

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

function cutLine(page: PDFPage, at: { x: number; y: number }, size: { width: number; height: number }) {
  page.drawRectangle({ x: at.x * MM, y: at.y * MM, width: size.width * MM, height: size.height * MM, borderColor: CUT_LINE, borderWidth: 0.35 });
}

/**
 * The PDF: A4 sheets (10 cards, or 9 Portrait cards; fronts, then backs arranged for two-sided
 * printing) or one card per page at real card size (front, then back) for a plastic card printer.
 */
export async function buildCardsPdf(cards: CardData[], school: CardSchool, format: CardFormat) {
  const pdf = await PDFDocument.create();
  pdf.setTitle(`${school.name}: student ID cards`);
  pdf.setCreator("Wardwise");
  const fonts = await loadFonts(pdf);
  const logo = school.logoPng ? await pdf.embedPng(school.logoPng) : null;
  const photos = await Promise.all(cards.map((c) => (c.photoJpeg ? pdf.embedJpg(c.photoJpeg) : null)));

  const design = DESIGNS[school.design] ?? DESIGNS.classic;
  const size = design.portrait ? { width: CARD.height, height: CARD.width } : { width: CARD.width, height: CARD.height };
  const face = { ...school, hasLogo: !!logo };
  // A pass is drawn dark on both sides, so the backs follow the cards on the sheet.
  const dayPass = cards.some((c) => c.dayPass);

  const front = (page: PDFPage, i: number, at: { x: number; y: number }) => {
    const pen = pdfPen(page, at, size, fonts, { photo: photos[i], logo });
    pen.begin();
    design.front(pen, { ...cards[i], hasPhoto: !!photos[i] }, face);
    pen.end();
  };
  const back = (page: PDFPage, at: { x: number; y: number }) => {
    const pen = pdfPen(page, at, size, fonts, { photo: null, logo });
    pen.begin();
    design.back(pen, face, dayPass);
    pen.end();
  };

  if (format === "single") {
    cards.forEach((_, i) => {
      front(pdf.addPage([size.width * MM, size.height * MM]), i, { x: 0, y: 0 });
      back(pdf.addPage([size.width * MM, size.height * MM]), { x: 0, y: 0 });
    });
  } else {
    const { slots } = sheetSlots(design.portrait);
    pages(cards.map((_, i) => i), cardsPerSheet(design.portrait)).forEach((sheet) => {
      const fronts = pdf.addPage([A4.width * MM, A4.height * MM]);
      sheet.forEach((card, i) => {
        front(fronts, card, slots[i]);
        cutLine(fronts, slots[i], size);
      });
      const backs = pdf.addPage([A4.width * MM, A4.height * MM]);
      sheet.forEach((_, i) => {
        const at = backSlot(i, design.portrait);
        back(backs, at);
        cutLine(backs, at, size);
      });
    });
  }
  return pdf.save();
}
