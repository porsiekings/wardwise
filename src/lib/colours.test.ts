import { expect, test } from "vitest";
import { contrast, INK, normaliseHex, WHITE } from "./colours";

test("matches the contrast figures in DESIGN.md", () => {
  expect(contrast("#0A3D8F", WHITE)).toBeCloseTo(10.1, 1);
  expect(contrast(INK, WHITE)).toBeCloseTo(16.5, 1);
  expect(contrast("#4B5866", WHITE)).toBeCloseTo(7.3, 1);
});

test("Samdeb green is readable with white text", () => {
  expect(contrast("#065F46", WHITE)).toBeGreaterThanOrEqual(4.5);
});

test("a light gold is not readable with white text", () => {
  expect(contrast("#FFD700", WHITE)).toBeLessThan(4.5);
});

test("contrast is the same in either order", () => {
  expect(contrast("#065F46", WHITE)).toBeCloseTo(contrast(WHITE, "#065F46"), 10);
});

test("normaliseHex tidies colour codes and rejects bad ones", () => {
  expect(normaliseHex("#065f46")).toBe("#065F46");
  expect(normaliseHex(" 0a3d8f ")).toBe("#0A3D8F");
  expect(normaliseHex("#06F")).toBeNull();
  expect(normaliseHex("green")).toBeNull();
});
