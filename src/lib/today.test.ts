import { describe, expect, it } from "vitest";
import { absenceText, familyStatusText, lastScanText } from "./today";

describe("the Today dashboard's words", () => {
  const now = new Date("2026-11-10T07:30:00Z"); // 8:30 am in Lagos

  it("says how long ago the last scan was, and where", () => {
    expect(lastScanText("2026-11-10T07:28:00Z", "Main gate", now, "2026-11-10")).toBe("Last scan 2 minutes ago at Main gate.");
    expect(lastScanText("2026-11-10T07:29:50Z", "Main gate", now, "2026-11-10")).toBe("Last scan just now at Main gate.");
    expect(lastScanText("2026-11-10T05:00:00Z", null, now, "2026-11-10")).toBe("Last scan at 6:00 am.");
    expect(lastScanText("2026-11-09T14:00:00Z", "Main gate", now, "2026-11-10")).toBe("No scans yet today.");
    expect(lastScanText(null, null, now, "2026-11-10")).toBe("No scans yet.");
  });

  it("says what happened to today's absence alerts", () => {
    const base = { school_day: true, absence_auto: true, absence_at: "09:00:00", absence_sent_count: null, absence_sent_at: null };
    expect(absenceText(base)).toBe("Go out automatically at 9:00.");
    expect(absenceText({ ...base, absence_auto: false })).toBe("Not sent yet today. Send them from Today at the gate.");
    expect(absenceText({ ...base, absence_sent_count: 34, absence_sent_at: "2026-11-10T08:00:00Z" })).toBe("Sent at 9:00 am for 34 students.");
    expect(absenceText({ ...base, absence_sent_count: 0, absence_sent_at: "2026-11-10T08:00:00Z" })).toBe(
      "Checked at 9:00 am: everyone was in or excused.",
    );
    expect(absenceText({ ...base, school_day: false })).toBe("Not a school day: no absence alerts.");
  });
});

describe("a parent's view of their child today", () => {
  it("says where the child is in plain words", () => {
    expect(familyStatusText("in", "2026-11-10T06:42:00Z", null, false)).toBe("In school since 7:42 am");
    expect(familyStatusText("in", "2026-11-10T06:52:00Z", null, true)).toBe("In school since 7:52 am (late)");
    expect(familyStatusText("out", "2026-11-10T06:42:00Z", "2026-11-10T14:34:00Z", false)).toBe("Went home at 3:34 pm");
    expect(familyStatusText("none", null, null, false)).toBe("Not in yet today");
    expect(familyStatusText("no_school", null, null, false)).toBe("No school today");
  });
});
