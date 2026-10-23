// Colour readability checks (docs/DESIGN.md). The database runs the same
// check; this copy lets the form explain the problem before saving.

export const INK = "#13202F";
export const WHITE = "#FFFFFF";
export const MIN_CONTRAST = 4.5;

/** "#065f46" or "065F46" becomes "#065F46"; anything else becomes null. */
export function normaliseHex(value: string): string | null {
  const v = value.trim().replace(/^#/, "").toUpperCase();
  return /^[0-9A-F]{6}$/.test(v) ? `#${v}` : null;
}

function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** WCAG contrast ratio between two #RRGGBB colours, for example 4.5 for 4.5:1. */
export function contrast(a: string, b: string): number {
  const [la, lb] = [luminance(a), luminance(b)];
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}
