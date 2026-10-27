import QRCode from "qrcode";

// The QR code on an ID card, as a grid of dark and light squares (modules).
// Drawn as sharp-edged squares straight into the PDF, so it prints crisply at any size.
// Medium error correction survives a scuffed or slightly bent laminated card.

export type QrMatrix = { size: number; isDark: (x: number, y: number) => boolean };

/** 4 light modules around the code, as the QR standard asks, so cameras find its edges. */
export const QUIET_ZONE = 4;

export function qrMatrix(text: string): QrMatrix {
  const qr = QRCode.create(text, { errorCorrectionLevel: "M" });
  const { size, data } = qr.modules;
  return { size, isDark: (x, y) => data[y * size + x] === 1 };
}

/** The code as RGBA pixels (with its quiet zone), for checking that a scanner can read it. */
export function qrPixels(text: string, pixelsPerModule = 4) {
  const m = qrMatrix(text);
  const side = (m.size + QUIET_ZONE * 2) * pixelsPerModule;
  const rgba = new Uint8ClampedArray(side * side * 4).fill(255);
  for (let y = 0; y < m.size; y++) {
    for (let x = 0; x < m.size; x++) {
      if (!m.isDark(x, y)) continue;
      for (let dy = 0; dy < pixelsPerModule; dy++) {
        for (let dx = 0; dx < pixelsPerModule; dx++) {
          const px = (x + QUIET_ZONE) * pixelsPerModule + dx;
          const py = (y + QUIET_ZONE) * pixelsPerModule + dy;
          const i = (py * side + px) * 4;
          rgba[i] = rgba[i + 1] = rgba[i + 2] = 0;
        }
      }
    }
  }
  return { rgba, side };
}
