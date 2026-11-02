import { describe, expect, it } from "vitest";
import { ScannerBuffer, timeOf, viewOf, type GateState } from "./gate";

describe("gate result screens (DESIGN.md states)", () => {
  it("has a headline, colour and sound for every answer", () => {
    const states: GateState[] = [
      "not_ready", "not_recognised", "card_disabled", "pass_expired", "not_active", "duplicate",
      "confirm_reentry", "checked_in", "checked_out", "not_saved", "offline",
    ];
    for (const state of states) {
      const v = viewOf({ state });
      expect(v.headline.length).toBeGreaterThan(3);
      expect(["green", "amber", "red", "dark"]).toContain(v.tone);
    }
  });

  it("shows a green check-in, with an amber Late tag and a warning sound when late", () => {
    expect(viewOf({ state: "checked_in" })).toMatchObject({ tone: "green", headline: "Checked in", sound: "ok", autoClear: true });
    const late = viewOf({ state: "checked_in", late: true, method: "manual" });
    expect(late.tags).toEqual([{ label: "Late", warn: true }, { label: "Manual" }]);
    expect(late.sound).toBe("warn");
  });

  it("asks for confirmation when a student who left comes back", () => {
    expect(viewOf({ state: "confirm_reentry" })).toMatchObject({ tone: "amber", headline: "Already left: coming back in?", autoClear: false });
  });

  it("notes early dismissal on check-out, and warns when it isn't cleared", () => {
    const cleared = viewOf({ state: "checked_out", left_early: true, cleared: true, cleared_reason: "Dentist" });
    expect(cleared.note).toEqual({ text: "Cleared to leave early: Dentist", warn: false });
    expect(cleared.sound).toBe("ok");
    const notCleared = viewOf({ state: "checked_out", left_early: true, cleared: false });
    expect(notCleared.note?.warn).toBe(true);
    expect(notCleared).toMatchObject({ sound: "warn", autoClear: false });
  });

  it("uses red, a long buzz and no auto-clear for every problem", () => {
    for (const state of ["not_recognised", "card_disabled", "not_active", "duplicate", "not_saved"] as const) {
      expect(viewOf({ state })).toMatchObject({ tone: "red", sound: "error", autoClear: false });
    }
    expect(viewOf({ state: "offline" }).tone).toBe("dark");
  });

  it("never says where another school's card is from", () => {
    expect(viewOf({ state: "not_recognised" }).detail).not.toMatch(/another school|other school/i);
  });

  it("shows times as people in Lagos read them", () => {
    expect(timeOf("2026-11-02T07:05:00Z")).toBe("8:05 am");
    expect(timeOf("2026-11-02T14:30:00Z")).toBe("3:30 pm");
  });
});

describe("handheld scanner input", () => {
  it("collects fast keys and returns the code on Enter", () => {
    const b = new ScannerBuffer();
    let out: string | null = null;
    "TAAAAAAAAAAAAAAAAAAAAAAA".split("").forEach((k, i) => (out = b.push(k, 1000 + i * 5) ?? out));
    expect(out).toBeNull();
    expect(b.push("Enter", 1200)).toBe("TAAAAAAAAAAAAAAAAAAAAAAA");
  });

  it("ignores Enter on its own, short bursts and keys like Shift", () => {
    const b = new ScannerBuffer();
    expect(b.push("Enter", 0)).toBeNull();
    for (const k of ["Shift", "a", "b"]) b.push(k, 10);
    expect(b.push("Enter", 20)).toBeNull();
  });

  it("starts afresh after a pause, so stray keys never join a scan", () => {
    const b = new ScannerBuffer();
    b.push("x", 0);
    "TAAAAAAAAAAAAAAAAAAAAAAA".split("").forEach((k, i) => b.push(k, 5000 + i));
    expect(b.push("Enter", 5100)).toBe("TAAAAAAAAAAAAAAAAAAAAAAA");
  });
});
