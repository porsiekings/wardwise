import { describe, expect, it } from "vitest";
import { dayLabel, groupByDay, timeLabel, whenLabel } from "./chats";

// 27 November 2026, 10:00 in Lagos (09:00 UTC).
const NOW = new Date("2026-11-27T09:00:00Z");

describe("a chat on screen", () => {
  it("names days as people in Lagos read them", () => {
    expect(dayLabel("2026-11-27T06:41:00Z", NOW)).toBe("Today");
    expect(dayLabel("2026-11-26T23:30:00Z", NOW)).toBe("Today"); // 11:30 pm UTC is already 12:30 am on the 27th in Lagos
    expect(dayLabel("2026-11-26T12:00:00Z", NOW)).toBe("Yesterday");
    expect(dayLabel("2026-11-25T12:00:00Z", NOW)).toBe("Wednesday, 25 November");
  });

  it("shows times the Nigerian way", () => {
    expect(timeLabel("2026-11-27T06:41:00Z")).toBe("7:41 am");
    expect(timeLabel("2026-11-27T13:05:00Z")).toBe("2:05 pm");
  });

  it("groups messages under each day, oldest first", () => {
    const days = groupByDay(
      [
        { id: "3", mine: true, body: "Thank you", created_at: "2026-11-27T07:00:00Z" },
        { id: "1", mine: false, body: "Good morning", created_at: "2026-11-26T12:00:00Z" },
        { id: "2", mine: true, body: "Hello", created_at: "2026-11-27T06:00:00Z" },
      ],
      NOW,
    );
    expect(days.map((d) => [d.label, d.lines.map((l) => l.id)])).toEqual([
      ["Yesterday", ["1"]],
      ["Today", ["2", "3"]],
    ]);
  });

  it("says when a chat was last active in the shortest clear way", () => {
    expect(whenLabel("2026-11-27T06:41:00Z", NOW)).toBe("7:41 am");
    expect(whenLabel("2026-11-26T12:00:00Z", NOW)).toBe("Yesterday");
    expect(whenLabel("2026-11-20T12:00:00Z", NOW)).toBe("20 Nov");
  });
});
