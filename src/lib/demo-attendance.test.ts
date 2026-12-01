import { describe, expect, test } from "vitest";
// Step 11: the invented past gate scans for the demo (scripts/demo-attendance.mjs).
import { dayScans, pastSchoolDays } from "../../scripts/attendance-plan.mjs";

const terms = [{ starts_on: "2026-09-14", ends_on: "2026-12-18" }];

describe("invented past gate scans for the demo", () => {
  test("school days only: weekdays in term, no holidays, never today or later", () => {
    const days = pastSchoolDays({ today: "2026-12-01", count: 15, terms, holidays: ["2026-11-20"] });
    expect(days).toHaveLength(15);
    for (const d of days) {
      expect(d < "2026-12-01").toBe(true);
      expect([0, 6]).not.toContain(new Date(`${d}T12:00:00Z`).getUTCDay());
    }
    expect(days).not.toContain("2026-11-20");
    expect(days[days.length - 1]).toBe("2026-11-30");
    expect([...days].sort()).toEqual(days);
  });

  test("stops at the start of term", () => {
    const days = pastSchoolDays({ today: "2026-09-17", count: 15, terms, holidays: [] });
    expect(days).toEqual(["2026-09-14", "2026-09-15", "2026-09-16"]);
  });

  test("a sensible day: most come, a few late, everyone who came leaves after coming", () => {
    const students = Array.from({ length: 400 }, (_, i) => ({ id: `student-${i}`, card_id: `card-${i}` }));
    const events = dayScans({ day: "2026-11-26", students, lateAfter: "07:45", close: "16:00", closeFriday: "13:00" });
    const ins = events.filter((e) => e.kind === "in");
    const outs = events.filter((e) => e.kind === "out");
    expect(ins.length).toBe(outs.length);
    expect(ins.length / students.length).toBeGreaterThan(0.9);
    const lateRate = ins.filter((e) => e.is_late).length / ins.length;
    expect(lateRate).toBeGreaterThan(0.03);
    expect(lateRate).toBeLessThan(0.15);
    for (const e of ins) expect(e.is_late).toBe(e.at.slice(11, 16) > "07:45");
    for (const e of ins) {
      const out = outs.find((o) => o.student_id === e.student_id)!;
      expect(out.at > e.at).toBe(true);
      // Normal leavers go at closing time or a little after.
      if (!out.left_early) expect(out.at.slice(11, 16) >= "16:00").toBe(true);
    }
  });

  test("Friday closes earlier, and the same day always gives the same scans", () => {
    const students = [{ id: "a", card_id: "c" }];
    const friday = dayScans({ day: "2026-11-27", students, lateAfter: "07:45", close: "16:00", closeFriday: "13:00" });
    const out = friday.find((e) => e.kind === "out");
    if (out && !out.left_early) expect(out.at.slice(11, 13)).toBe("13");
    expect(dayScans({ day: "2026-11-27", students, lateAfter: "07:45", close: "16:00", closeFriday: "13:00" })).toEqual(friday);
  });
});
