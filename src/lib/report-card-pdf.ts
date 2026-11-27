import "server-only";
import { readFile } from "node:fs/promises";
import fontkit from "@pdf-lib/fontkit";
import { PDFDocument, rgb, type PDFFont, type PDFPage } from "pdf-lib";
import { ordinal, scoreText, termName, type Band } from "./grading";

// The term's result as an A4 report card (step 8), in the school's colours with its logo, name
// and motto. Made fresh for each download from the same database results the screens show.

export type ReportSchool = { name: string; brand: string; motto: string | null; address: string | null; phone: string | null; logoPng: Uint8Array | null };
export type ReportSummary = {
  full_name: string;
  admission_no: string;
  class_label: string;
  term_number: number;
  year_name: string;
  average: number | null;
  place: number | null;
  out_of: number | null;
  school_days: number;
  present: number;
  teacher_comment: string | null;
  recommendation: string | null;
  principal_comment: string | null;
  next_term_starts: string | null;
  published_at: string | null;
  ca_max: number;
  exam_max: number;
  show_position: boolean;
};
export type ReportLine = { subject: string; ca: number | null; exam: number | null; total: number; grade: string; remark: string; place: number | null; out_of: number | null };

const MM = 72 / 25.4;
const W = 210 * MM;
const H = 297 * MM;
const INK = rgb(0x13 / 255, 0x20 / 255, 0x2f / 255);
const MUTED = rgb(0x4b / 255, 0x58 / 255, 0x66 / 255);
const LINE = rgb(0xd6 / 255, 0xdd / 255, 0xe5 / 255);
const ZEBRA = rgb(0xf4 / 255, 0xf3 / 255, 0xf0 / 255);
const WHITE = rgb(1, 1, 1);
const hex = (h: string) => rgb(parseInt(h.slice(1, 3), 16) / 255, parseInt(h.slice(3, 5), 16) / 255, parseInt(h.slice(5, 7), 16) / 255);

type Fonts = { regular: PDFFont; bold: PDFFont };

/** Text the font can draw: accents fall back to their plain letter. */
function printable(text: string, font: PDFFont) {
  const chars = new Set(font.getCharacterSet());
  return [...text.normalize("NFD").replace(/\p{M}/gu, "")].map((c) => (chars.has(c.codePointAt(0)!) ? c : "?")).join("");
}

function wrap(text: string, font: PDFFont, size: number, maxWidth: number, maxLines: number) {
  const words = printable(text, font).split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let line = "";
  for (const word of words) {
    const next = line ? `${line} ${word}` : word;
    if (font.widthOfTextAtSize(next, size) <= maxWidth) line = next;
    else {
      if (line) lines.push(line);
      line = word;
    }
  }
  if (line) lines.push(line);
  return lines.slice(0, maxLines);
}

function text(page: PDFPage, value: string, x: number, y: number, size: number, font: PDFFont, color = INK, align: "left" | "center" | "right" = "left") {
  const t = printable(value, font);
  const w = font.widthOfTextAtSize(t, size);
  page.drawText(t, { x: align === "left" ? x : align === "center" ? x - w / 2 : x - w, y, size, font, color });
}

const date = (iso: string) => new Intl.DateTimeFormat("en-NG", { day: "numeric", month: "long", year: "numeric", timeZone: "Africa/Lagos" }).format(new Date(iso));

export async function buildReportCardPdf(school: ReportSchool, r: ReportSummary, lines: ReportLine[], bands: Band[]) {
  const pdf = await PDFDocument.create();
  pdf.registerFontkit(fontkit);
  const [reg, bold] = await Promise.all([
    readFile(new URL("./card-fonts/atkinson-hyperlegible-latin-400-normal.woff", import.meta.url)),
    readFile(new URL("./card-fonts/atkinson-hyperlegible-latin-700-normal.woff", import.meta.url)),
  ]);
  const f: Fonts = { regular: await pdf.embedFont(reg, { subset: true }), bold: await pdf.embedFont(bold, { subset: true }) };
  pdf.setTitle(`${r.full_name}: ${termName(r.term_number)} result, ${r.year_name}`);
  pdf.setAuthor(school.name);
  const page = pdf.addPage([W, H]);
  const brand = hex(school.brand);
  const left = 16 * MM;
  const right = W - 16 * MM;

  // ---- Header band: logo, name, motto, contact ----
  page.drawRectangle({ x: 0, y: H - 46 * MM, width: W, height: 46 * MM, color: brand });
  let nameX = left;
  if (school.logoPng) {
    try {
      const logo = await pdf.embedPng(school.logoPng);
      const side = 26 * MM;
      page.drawRectangle({ x: left, y: H - 36 * MM, width: side, height: side, color: WHITE });
      const scale = Math.min((side - 4) / logo.width, (side - 4) / logo.height);
      page.drawImage(logo, { x: left + (side - logo.width * scale) / 2, y: H - 36 * MM + (side - logo.height * scale) / 2, width: logo.width * scale, height: logo.height * scale });
      nameX = left + side + 6 * MM;
    } catch {
      /* no logo: the name starts at the margin */
    }
  }
  text(page, school.name.toUpperCase(), nameX, H - 20 * MM, 18, f.bold, WHITE);
  if (school.motto) text(page, `"${school.motto}"`, nameX, H - 27 * MM, 10, f.regular, WHITE);
  const contact = [school.address, school.phone].filter(Boolean).join("  ·  ");
  if (contact) text(page, contact, nameX, H - 34 * MM, 8.5, f.regular, WHITE);
  // A thin gold rule under the band.
  page.drawRectangle({ x: 0, y: H - 47.5 * MM, width: W, height: 1.5 * MM, color: rgb(0xf5 / 255, 0xb7 / 255, 0) });

  // ---- Title and pupil ----
  let y = H - 60 * MM;
  text(page, `${termName(r.term_number)} result, ${r.year_name}`.toUpperCase(), left, y, 13, f.bold, brand);
  y -= 9 * MM;
  const facts: [string, string][] = [
    ["Name", r.full_name],
    ["Class", r.class_label],
    ["Admission no.", r.admission_no],
    ["Attendance", `${r.present} of ${r.school_days} days`],
    ["Average", r.average === null ? "–" : `${scoreText(Number(r.average))}%`],
    ...(r.show_position && r.place ? ([["Position in class", `${ordinal(r.place)} of ${r.out_of}`]] as [string, string][]) : []),
  ];
  const colW = (right - left) / 3;
  facts.forEach(([k, v], i) => {
    const x = left + (i % 3) * colW;
    const yy = y - Math.floor(i / 3) * 12 * MM;
    text(page, k, x, yy, 8.5, f.regular, MUTED);
    text(page, wrap(v, f.bold, 11, colW - 4 * MM, 1)[0] ?? "", x, yy - 5 * MM, 11, f.bold);
  });
  y -= Math.ceil(facts.length / 3) * 12 * MM + 4 * MM;

  // ---- Subjects table ----
  const cols = [
    { label: "Subject", x: left + 3 * MM, align: "left" as const },
    { label: `CA /${r.ca_max}`, x: left + 82 * MM, align: "center" as const },
    { label: `Exam /${r.exam_max}`, x: left + 102 * MM, align: "center" as const },
    { label: "Total", x: left + 120 * MM, align: "center" as const },
    { label: "Grade", x: left + 136 * MM, align: "center" as const },
    { label: "Remark", x: left + 146 * MM, align: "left" as const },
    ...(r.show_position ? [{ label: "Pos.", x: right - 3 * MM, align: "right" as const }] : []),
  ];
  const rowH = 7.2 * MM;
  page.drawRectangle({ x: left, y: y - rowH + 2 * MM, width: right - left, height: rowH, color: brand });
  cols.forEach((c) => text(page, c.label, c.x, y - 2.6 * MM, 8.5, f.bold, WHITE, c.align));
  y -= rowH;
  lines.forEach((l, i) => {
    if (i % 2 === 1) page.drawRectangle({ x: left, y: y - rowH + 2 * MM, width: right - left, height: rowH, color: ZEBRA });
    const values = [
      wrap(l.subject, f.bold, 9.5, 76 * MM, 1)[0] ?? "",
      scoreText(l.ca),
      scoreText(l.exam),
      scoreText(l.total),
      l.grade,
      l.remark,
      ...(r.show_position ? [l.place ? ordinal(l.place) : ""] : []),
    ];
    cols.forEach((c, j) => text(page, values[j], c.x, y - 2.6 * MM, 9.5, j === 0 || j === 3 || j === 4 ? f.bold : f.regular, INK, c.align));
    y -= rowH;
  });
  page.drawLine({ start: { x: left, y: y + 2 * MM }, end: { x: right, y: y + 2 * MM }, thickness: 0.8, color: LINE });

  // ---- Grading key ----
  y -= 4 * MM;
  const key = bands.map((b) => `${b.grade} ${b.min}+`).join("   ");
  wrap(`Grades: ${key}`, f.regular, 7.5, right - left, 2).forEach((t, i) => text(page, t, left, y - i * 3.6 * MM, 7.5, f.regular, MUTED));
  y -= 12 * MM;

  // ---- Comments ----
  const block = (title: string, body: string | null) => {
    text(page, title, left, y, 9, f.bold, brand);
    y -= 5 * MM;
    for (const t of wrap(body ?? "–", f.regular, 10, right - left, 3)) {
      text(page, t, left, y, 10, f.regular);
      y -= 4.8 * MM;
    }
    y -= 3 * MM;
  };
  block("Class teacher's comment", r.teacher_comment);
  block("Recommendation", r.recommendation);
  block("Principal's comment", r.principal_comment);
  if (r.next_term_starts) block("Next term begins", date(r.next_term_starts));

  // ---- Footer ----
  page.drawLine({ start: { x: left, y: 18 * MM }, end: { x: right, y: 18 * MM }, thickness: 0.6, color: LINE });
  text(page, r.published_at ? `Published ${date(r.published_at)}` : "Not published yet (staff copy)", left, 12 * MM, 8, f.regular, MUTED);
  text(page, "Made with Wardwise", right, 12 * MM, 8, f.regular, MUTED, "right");

  return pdf.save();
}
