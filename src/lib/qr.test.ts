import jsQR from "jsqr";
import { describe, expect, it } from "vitest";
import { qrMatrix, qrPixels } from "./qr";

const ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
const randomToken = () => Array.from({ length: 24 }, () => ALPHABET[Math.floor(Math.random() * 31)]).join("");

describe("ID card QR codes", () => {
  it("a scanner reads back exactly the token, for many different tokens", () => {
    for (let i = 0; i < 25; i++) {
      const token = randomToken();
      const { rgba, side } = qrPixels(token);
      const read = jsQR(rgba, side, side);
      expect(read?.data).toBe(token);
    }
  });

  it("still reads when printed small (2 pixels per square)", () => {
    const token = randomToken();
    const { rgba, side } = qrPixels(token, 2);
    expect(jsQR(rgba, side, side)?.data).toBe(token);
  });

  it("a 24-character token fits a small, easy-to-scan code (25 x 25 squares)", () => {
    expect(qrMatrix(randomToken()).size).toBe(25);
  });
});
