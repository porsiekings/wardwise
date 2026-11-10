import "server-only";
import { readFile } from "node:fs/promises";
import fontkit from "@pdf-lib/fontkit";
import { PDFDocument, rgb, type PDFFont, type PDFPage } from "pdf-lib";
import writeXlsxFile from "write-excel-file/node";
import type { Table } from "./attendance";

// Attendance reports as Excel and as an A4 PDF (FR-7.3). Made fresh for each download, never stored.

export type ReportMeta = {
  school: string;
  brand: string;
  title: string; // "JSS 1A attendance"
  range: string; // "Mon 2 Nov to Fri 6 Nov 2026"
  note?: string; // "4 students · 92% attendance"
};

export async function attendanceXlsx(meta: ReportMeta, table: Table): Promise<Buffer> {
  const bold = (value: string) => ({ value, fontWeight: "bold" as const });
  return writeXlsxFile(
    [
      [bold(`${meta.school}: ${meta.title}`)],
      [meta.range],
      ...(meta.note ? [[meta.note]] : []),
      [],
      table.headers.map(bold),
      ...table.rows.map((r) => r.map((v) => (/^\d+$/.test(v) ? Number(v) : v))),
    ],
    { columns: table.headers.map((h, i) => ({ width: i === 0 ? 30 : h.length > 10 ? 14 : 12 })) },
  ).toBuffer();
}

const INK = rgb(0x13 / 255, 0x20 / 255, 0x2f / 255);
const MUTED = rgb(0x4b / 255, 0x58 / 255, 0x66 / 255);
const LINE = rgb(0xd6 / 255, 0xdd / 255, 0xe5 / 255);
const WHITE = rgb(1, 1, 1);
const hex = (h: string) => rgb(parseInt(h.slice(1, 3), 16) / 255, parseInt(h.slice(3, 5), 16) / 255, parseInt(h.slice(5, 7), 16) / 255);

/** Text the font can draw: accents fall back to their plain letter. */
function printable(text: string, font: PDFFont) {
  const chars = new Set(font.getCharacterSet());
  return [...text.normalize("NFD").replace(/\p{M}/gu, "").replaceAll("–", "-")]
    .map((c) => (chars.has(c.codePointAt(0)!) ? c : "?"))
    .join("");
}

/** Cuts text to fit a width, ending with "...". */
function fit(text: string, font: PDFFont, size: number, width: number) {
  let t = printable(text, font);
  if (font.widthOfTextAtSize(t, size) <= width) return t;
  while (t.length > 1 && font.widthOfTextAtSize(`${t}...`, size) > width) t = t.slice(0, -1);
  return `${t}...`;
}

export async function attendancePdf(meta: ReportMeta, table: Table): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  pdf.registerFontkit(fontkit);
  const [regularFile, boldFile] = await Promise.all([
    readFile(new URL("./card-fonts/atkinson-hyperlegible-latin-400-normal.woff", import.meta.url)),
    readFile(new URL("./card-fonts/atkinson-hyperlegible-latin-700-normal.woff", import.meta.url)),
  ]);
  const regular = await pdf.embedFont(regularFile, { subset: true });
  const bold = await pdf.embedFont(boldFile, { subset: true });

  // A4 landscape for wide class reports, portrait for one student's days.
  const wide = table.headers.length > 6;
  const [W, H] = wide ? [841.89, 595.28] : [595.28, 841.89];
  const M = 36;
  const size = 9;
  const rowH = 18;
  const usable = W - 2 * M;
  // The first column (student or day) gets the most room; the rest share what's left.
  const firstW = wide ? 170 : 110;
  const otherW = (usable - firstW) / (table.headers.length - 1);
  const xs = table.headers.map((_, i) => (i === 0 ? M : M + firstW + (i - 1) * otherW));
  const widths = table.headers.map((_, i) => (i === 0 ? firstW : otherW) - 6);
  const brand = hex(meta.brand);

  let page!: PDFPage;
  let y = 0;
  let pageNo = 0;
  const newPage = () => {
    page = pdf.addPage([W, H]);
    pageNo++;
    page.drawRectangle({ x: 0, y: H - 56, width: W, height: 56, color: brand });
    page.drawText(fit(meta.school, bold, 14, usable), { x: M, y: H - 34, size: 14, font: bold, color: WHITE });
    page.drawText(fit(`${meta.title} · ${meta.range}`, regular, 10, usable), { x: M, y: H - 49, size: 10, font: regular, color: WHITE });
    y = H - 80;
    if (pageNo === 1 && meta.note) {
      page.drawText(printable(meta.note, bold), { x: M, y, size: 10, font: bold, color: INK });
      y -= 22;
    }
    table.headers.forEach((h, i) => page.drawText(fit(h, bold, size, widths[i]), { x: xs[i], y, size, font: bold, color: INK }));
    y -= 6;
    page.drawLine({ start: { x: M, y }, end: { x: W - M, y }, thickness: 1, color: INK });
    y -= rowH - 5;
  };
  newPage();
  for (const row of table.rows) {
    if (y < M + 24) newPage();
    row.forEach((v, i) => page.drawText(fit(v, i === 0 ? bold : regular, size, widths[i]), { x: xs[i], y, size, font: i === 0 ? bold : regular, color: INK }));
    page.drawLine({ start: { x: M, y: y - 6 }, end: { x: W - M, y: y - 6 }, thickness: 0.4, color: LINE });
    y -= rowH;
  }
  if (table.rows.length === 0) {
    page.drawText("No school days in these dates.", { x: M, y, size: 10, font: regular, color: MUTED });
  }
  const pages = pdf.getPages();
  pages.forEach((p, i) =>
    p.drawText(`Wardwise · worked out from the gate records · page ${i + 1} of ${pages.length}`, {
      x: M,
      y: 20,
      size: 8,
      font: regular,
      color: MUTED,
    }),
  );
  return pdf.save();
}
