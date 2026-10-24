import { describe, expect, test } from "vitest";
import { checkSection, HOUSE_COLOURS, readSections } from "./website-sections";
import { contrast } from "./colours";

const SCHOOL = "00000000-0000-0000-0000-0000000000aa";

describe("homepage section rules", () => {
  test("good items pass and are tidied", () => {
    const r = checkSection("day", [{ time: "7:30", label: " Arrive ", title: "Through the gate", text: "Students tap in.", path: "" }]);
    expect(r).toEqual({ ok: true, items: [{ time: "7:30", label: "Arrive", title: "Through the gate", text: "Students tap in.", path: null }] });
  });

  test("each problem gets a plain-English message naming the item", () => {
    const r = checkSection("day", [{ time: "7.30am", label: "", title: "x", text: "", path: "" }]);
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.errors).toContain("Moment 1: write the time like 7:30.");
      expect(r.errors.join(" ")).toMatch(/one-word name/);
    }
  });

  test("lists can't grow past their limit", () => {
    const five = Array.from({ length: 5 }, () => ({ path: `${SCHOOL}/prints/a.webp`, caption: "Hi there" }));
    expect(checkSection("prints", five)).toEqual({ ok: false, errors: ["You can have up to 4 items here."] });
  });

  test("a print needs a real photo in the school's storage", () => {
    expect(checkSection("prints", [{ path: "https://evil.example/x.png", caption: "Nice" }]).ok).toBe(false);
    expect(checkSection("prints", [{ path: `${SCHOOL}/prints/a.webp`, caption: "Nice" }]).ok).toBe(true);
  });

  test("house colours come from the safe list, and points are whole numbers", () => {
    expect(checkSection("houses", [{ name: "Gold", value: "Courage", colour: "gold", points: "64" }])).toEqual({
      ok: true,
      items: [{ name: "Gold", value: "Courage", colour: "gold", points: 64 }],
    });
    expect(checkSection("houses", [{ name: "Gold", value: "", colour: "#ff0", points: "" }]).ok).toBe(false);
    expect(checkSection("houses", [{ name: "Gold", value: "", colour: "gold", points: "1.5" }]).ok).toBe(false);
  });

  test("saved points (numbers) read back the same as typed points (text)", () => {
    const saved = readSections({ houses: [{ name: "Gold", value: "Courage", colour: "gold", points: 64 }] });
    expect(saved.houses[0].points).toBe(64);
  });

  test("every fixed house colour is readable with its text colour", () => {
    for (const [key, c] of Object.entries(HOUSE_COLOURS)) {
      if (key === "brand") continue; // the school's colour is checked when the school is set up
      expect(contrast(c.fill, c.text), key).toBeGreaterThanOrEqual(4.5);
    }
  });

  test("stored sections that are malformed are left out, never shown", () => {
    const s = readSections({ quotes: [{ text: "x", who: "" }], houses: "not a list" });
    expect(s.quotes).toEqual([]);
    expect(s.houses).toEqual([]);
  });
});
