// Where ID cards sit on the page. All sizes in millimetres; the PDF works in points.

export const MM = 72 / 25.4;

/** A standard ID card (ISO/IEC 7810 ID-1, the size of a bank card). */
export const CARD = { width: 85.6, height: 54 } as const;

/** A4 paper, portrait. */
export const A4 = { width: 210, height: 297 } as const;

/** 2 columns x 5 rows, with gaps for cutting. Office printers can't print the outer ~5 mm. */
export const SHEET = { columns: 2, rows: 5, gapX: 6, gapY: 3 } as const;

export const CARDS_PER_SHEET = SHEET.columns * SHEET.rows;

/** Portrait cards (54 x 85.6 mm, the "Portrait" design): 3 across and 3 down. */
export const PORTRAIT_SHEET = { columns: 3, rows: 3, gapX: 6, gapY: 3 } as const;

const layout = (portrait: boolean) =>
  portrait
    ? { ...PORTRAIT_SHEET, width: CARD.height, height: CARD.width }
    : { ...SHEET, width: CARD.width, height: CARD.height };

export const cardsPerSheet = (portrait = false) => layout(portrait).columns * layout(portrait).rows;

/** The bottom-left corner of each card on an A4 sheet (PDF origin is the bottom-left of the page). */
export function sheetSlots(portrait = false) {
  const s = layout(portrait);
  const usedWidth = s.columns * s.width + (s.columns - 1) * s.gapX;
  const usedHeight = s.rows * s.height + (s.rows - 1) * s.gapY;
  const left = (A4.width - usedWidth) / 2;
  const bottom = (A4.height - usedHeight) / 2;
  const slots: { x: number; y: number }[] = [];
  for (let row = 0; row < s.rows; row++) {
    for (let col = 0; col < s.columns; col++) {
      slots.push({
        x: left + col * (s.width + s.gapX),
        // Row 0 at the top of the page.
        y: A4.height - bottom - (row + 1) * s.height - row * s.gapY,
      });
    }
  }
  return { slots, margin: { left, bottom }, card: { width: s.width, height: s.height } };
}

/**
 * The back of each card on the sheet's reverse side. For two-sided printing (flipped on the
 * long edge), the columns swap so each back lands behind its own front.
 */
export function backSlot(index: number, portrait = false) {
  const { slots } = sheetSlots(portrait);
  const { columns } = layout(portrait);
  const row = Math.floor(index / columns);
  const col = index % columns;
  return slots[row * columns + (columns - 1 - col)];
}

/** Splits a list into pages of the given size. */
export function pages<T>(items: T[], perPage: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += perPage) out.push(items.slice(i, i + perPage));
  return out;
}
