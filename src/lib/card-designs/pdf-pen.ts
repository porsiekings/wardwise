import {
  appendBezierCurve,
  clip,
  closePath,
  endPath,
  lineTo,
  moveTo,
  popGraphicsState,
  pushGraphicsState,
  rectangle,
  rgb,
  type PDFFont,
  type PDFImage,
  type PDFOperator,
  type PDFPage,
} from "pdf-lib";
import { MM } from "../card-layout";
import { QUIET_ZONE, qrMatrix } from "../qr";
import type { Paint, Pen } from "./pen";

// The pen that draws a card into a PDF page with pdf-lib. Its corner (x, y) is the card's
// bottom-left on the page, in mm; designs measure from the top-left, so y is flipped here.

export type Fonts = { regular: PDFFont; bold: PDFFont };

const colour = (h: string) => rgb(parseInt(h.slice(1, 3), 16) / 255, parseInt(h.slice(3, 5), 16) / 255, parseInt(h.slice(5, 7), 16) / 255);

/** Text the font can draw: accents fall back to their plain letter (Adébáyọ̀ -> Adebayo). */
export function printable(text: string, font: PDFFont) {
  const chars = new Set(font.getCharacterSet());
  return [...text.normalize("NFD").replace(/\p{M}/gu, "")].map((c) => (chars.has(c.codePointAt(0)!) ? c : "?")).join("");
}

/** A rounded rectangle as a path (PDF points, origin bottom-left). r = half the side gives a circle. */
function roundedOps(x: number, y: number, w: number, h: number, r: number): PDFOperator[] {
  const k = 0.5523 * r;
  return [
    moveTo(x + r, y),
    lineTo(x + w - r, y),
    appendBezierCurve(x + w - r + k, y, x + w, y + r - k, x + w, y + r),
    lineTo(x + w, y + h - r),
    appendBezierCurve(x + w, y + h - r + k, x + w - r + k, y + h, x + w - r, y + h),
    lineTo(x + r, y + h),
    appendBezierCurve(x + r - k, y + h, x, y + h - r + k, x, y + h - r),
    lineTo(x, y + r),
    appendBezierCurve(x, y + r - k, x + r - k, y, x + r, y),
    closePath(),
  ];
}

/** An SVG path for a rounded rectangle, in points, drawn from its top-left (pdf-lib flips y). */
function roundedSvg(w: number, h: number, r: number) {
  return `M ${r} 0 H ${w - r} A ${r} ${r} 0 0 1 ${w} ${r} V ${h - r} A ${r} ${r} 0 0 1 ${w - r} ${h} H ${r} A ${r} ${r} 0 0 1 0 ${h - r} V ${r} A ${r} ${r} 0 0 1 ${r} 0 Z`;
}

export function pdfPen(
  page: PDFPage,
  at: { x: number; y: number },
  size: { width: number; height: number },
  fonts: Fonts,
  images: { photo: PDFImage | null; logo: PDFImage | null },
): Pen & { begin(): void; end(): void } {
  const X = (mm: number) => (at.x + mm) * MM;
  const Y = (mm: number) => (at.y + size.height - mm) * MM;
  const font = (bold?: boolean) => (bold ? fonts.bold : fonts.regular);
  const paint = (o: Paint) => ({
    color: o.fill ? colour(o.fill) : undefined,
    opacity: o.opacity,
    borderColor: o.stroke ? colour(o.stroke) : undefined,
    borderWidth: o.stroke ? (o.strokeWidth ?? 0.3) * MM : undefined,
  });

  return {
    width: size.width,
    height: size.height,
    // Everything a card draws stays inside the card.
    begin() {
      page.pushOperators(pushGraphicsState(), rectangle(X(0), Y(size.height), size.width * MM, size.height * MM), clip(), endPath());
    },
    end() {
      page.pushOperators(popGraphicsState());
    },
    rect(x, y, w, h, o) {
      const r = Math.min(o.radius ?? 0, w / 2, h / 2);
      if (r > 0) page.drawSvgPath(roundedSvg(w * MM, h * MM, r * MM), { x: X(x), y: Y(y), ...paint(o), borderOpacity: o.opacity });
      else page.drawRectangle({ x: X(x), y: Y(y + h), width: w * MM, height: h * MM, ...paint(o), borderOpacity: o.opacity });
    },
    circle(cx, cy, r, o) {
      page.drawCircle({ x: X(cx), y: Y(cy), size: r * MM, ...paint(o), borderOpacity: o.opacity });
    },
    pattern(x, y, w, h, o) {
      // Diagonal bands 1.2 mm wide every 4 mm, clipped to the box.
      const step = 4;
      let d = "";
      for (let s = -h; s < w; s += step) d += `M ${s * MM} ${h * MM} L ${(s + 1.2) * MM} ${h * MM} L ${(s + 1.2 + h) * MM} 0 L ${(s + h) * MM} 0 Z `;
      page.pushOperators(pushGraphicsState(), rectangle(X(x), Y(y + h), w * MM, h * MM), clip(), endPath());
      page.drawSvgPath(d, { x: X(x), y: Y(y), color: colour(o.colour), opacity: o.opacity });
      page.pushOperators(popGraphicsState());
    },
    text(s, x, y, o) {
      const f = font(o.bold);
      const left = o.align === "center" ? x * MM - f.widthOfTextAtSize(s, o.size) / 2 : x * MM;
      page.drawText(s, { x: at.x * MM + left, y: Y(y), size: o.size, font: f, color: colour(o.colour) });
    },
    image(which, x, y, w, h, o = {}) {
      const img = images[which];
      if (!img) return;
      // Photos fill their box (cropped); logos fit inside it.
      const scale = which === "photo" ? Math.max(w / img.width, h / img.height) : Math.min(w / img.width, h / img.height);
      const iw = img.width * scale;
      const ih = img.height * scale;
      const r = o.round ? Math.min(w, h) / 2 : (o.radius ?? 0);
      const clipped = which === "photo" || r > 0;
      if (clipped) page.pushOperators(pushGraphicsState(), ...roundedOps(X(x), Y(y + h), w * MM, h * MM, r * MM), clip(), endPath());
      page.drawImage(img, { x: X(x + (w - iw) / 2), y: Y(y + (h + ih) / 2), width: iw * MM, height: ih * MM, opacity: o.opacity });
      if (clipped) page.pushOperators(popGraphicsState());
    },
    qr(token, x, y, side) {
      const m = qrMatrix(token);
      const cell = (side * MM) / (m.size + QUIET_ZONE * 2);
      const left = X(x);
      const top = Y(y);
      page.drawRectangle({ x: left, y: top - side * MM, width: side * MM, height: side * MM, color: rgb(1, 1, 1) });
      for (let row = 0; row < m.size; row++) {
        for (let col = 0; col < m.size; col++) {
          if (!m.isDark(col, row)) continue;
          // A hair wider than the module, so neighbouring squares join without white seams.
          page.drawRectangle({
            x: left + (col + QUIET_ZONE) * cell,
            y: top - (row + QUIET_ZONE + 1) * cell,
            width: cell + 0.05,
            height: cell + 0.05,
            color: rgb(0, 0, 0),
          });
        }
      }
    },
    measure: (s, size, bold) => font(bold).widthOfTextAtSize(s, size) / MM,
    clean: (s, bold) => printable(s, font(bold)),
  };
}
