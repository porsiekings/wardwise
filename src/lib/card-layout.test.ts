import { describe, expect, it } from "vitest";
import { A4, backSlot, CARD, CARDS_PER_SHEET, pages, sheetSlots } from "./card-layout";

describe("ID card sheet layout", () => {
  const { slots, margin } = sheetSlots();

  it("fits 10 real-size cards on A4, inside the area an office printer can print", () => {
    expect(CARDS_PER_SHEET).toBe(10);
    expect(slots).toHaveLength(10);
    expect(margin.left).toBeGreaterThanOrEqual(5);
    expect(margin.bottom).toBeGreaterThanOrEqual(5);
    for (const s of slots) {
      expect(s.x).toBeGreaterThanOrEqual(5);
      expect(s.y).toBeGreaterThanOrEqual(5);
      expect(s.x + CARD.width).toBeLessThanOrEqual(A4.width - 5);
      expect(s.y + CARD.height).toBeLessThanOrEqual(A4.height - 5);
    }
  });

  it("leaves a cutting gap between every pair of cards", () => {
    for (let i = 0; i < slots.length; i++) {
      for (let j = i + 1; j < slots.length; j++) {
        const a = slots[i];
        const b = slots[j];
        const apartX = a.x + CARD.width <= b.x || b.x + CARD.width <= a.x;
        const apartY = a.y + CARD.height <= b.y || b.y + CARD.height <= a.y;
        expect(apartX || apartY).toBe(true);
      }
    }
  });

  it("puts each card's back behind its front when printed on both sides", () => {
    // First row: front on the left, so its back is on the right of the reverse page.
    expect(backSlot(0)).toEqual(slots[1]);
    expect(backSlot(1)).toEqual(slots[0]);
    expect(backSlot(9)).toEqual(slots[8]);
  });

  it("splits cards into sheets of 10", () => {
    expect(pages(Array.from({ length: 23 }, (_, i) => i), 10).map((p) => p.length)).toEqual([10, 10, 3]);
  });
});
