import { describe, expect, it } from "vitest";
import { dayTable, presetRange, rateText, summaryTable, totals, type DayRow, type SummaryRow } from "./attendance";

const ada: SummaryRow = {
  student_id: "a",
  full_name: "Ada Bello",
  admission_no: "SAM/0001",
  class_label: "JSS 1A",
  school_days: 4,
  present: 3,
  late: 1,
  absent: 0,
  excused: 1,
  left_early: 1,
  manual: 0,
  rate: 75,
};

describe("attendance report tables", () => {
  it("has one line per student with every total and the percentage", () => {
    const t = summaryTable([ada]);
    expect(t.headers).toEqual(["Student", "Admission no.", "Class", "School days", "Present", "Late", "Absent", "Excused", "Left early", "Attendance"]);
    expect(t.rows).toEqual([["Ada Bello", "SAM/0001", "JSS 1A", "4", "3", "1", "0", "1", "1", "75%"]]);
  });

  it("has one line per day for a single student, with times and notes", () => {
    const day: DayRow = {
      student_id: "a",
      full_name: "Ada Bello",
      admission_no: "SAM/0001",
      class_label: "JSS 1A",
      day: "2026-11-05",
      status: "present",
      first_in: "2026-11-05T06:40:00Z",
      last_out: "2026-11-05T11:00:00Z",
      left_early: true,
      manual: true,
      excused_reason: null,
    };
    expect(dayTable([day]).rows).toEqual([["Thu 5 Nov 2026", "Present", "7:40 am", "12:00 pm", "Left early; Manual entry"]]);
  });

  it("shows percentages simply, and a dash when there were no school days", () => {
    expect(rateText(96.5)).toBe("96.5%");
    expect(rateText(100)).toBe("100%");
    expect(rateText("75.0")).toBe("75%");
    expect(rateText(null)).toBe("–");
  });

  it("adds up a class", () => {
    expect(totals([ada, { ...ada, present: 4, late: 0, excused: 0, rate: 100 }])).toEqual({ students: 2, late: 1, absent: 0, rate: 87.5 });
    expect(totals([]).rate).toBeNull();
  });
});

describe("date ranges", () => {
  it("starts this week on Monday", () => {
    expect(presetRange("week", "2026-11-05", null, null)).toEqual({ from: "2026-11-02", to: "2026-11-05" });
    expect(presetRange("week", "2026-11-08", null, null)).toEqual({ from: "2026-11-02", to: "2026-11-08" });
  });

  it("covers this month, this term and this year up to today", () => {
    expect(presetRange("month", "2026-11-05", null, null)).toEqual({ from: "2026-11-01", to: "2026-11-05" });
    expect(presetRange("term", "2026-11-05", { starts_on: "2026-09-07", ends_on: "2026-12-11" }, null)).toEqual({
      from: "2026-09-07",
      to: "2026-11-05",
    });
    expect(presetRange("year", "2027-08-01", null, { starts_on: "2026-09-07", ends_on: "2027-07-23" })).toEqual({
      from: "2026-09-07",
      to: "2027-07-23",
    });
  });
});
