import { describe, expect, it } from "vitest";
import { fillTemplate, isPracticeNumber, sandboxSend, sendingAllowed, smsParts } from "./sandbox";

describe("the practice sender", () => {
  it("only ever 'sends' to practice numbers", () => {
    expect(isPracticeNumber("+2348000003001")).toBe(true);
    expect(isPracticeNumber("+2348031234567")).toBe(false);
    expect(sandboxSend("whatsapp", "+2348031234567", "Hello", "abc12345")).toEqual({
      ok: false,
      error: "Practice mode only sends to practice numbers (0800 000 ...).",
    });
  });

  it("delivers to ordinary practice numbers", () => {
    expect(sandboxSend("whatsapp", "+2348000003001", "Hello", "abc12345")).toEqual({ ok: true, ref: "practice-whatsapp-abc12345" });
  });

  it("fails WhatsApp for numbers ending in 99, so the SMS fallback can be tested", () => {
    expect(sandboxSend("whatsapp", "+2348000000099", "Hello", "x").ok).toBe(false);
    expect(sandboxSend("sms", "+2348000000099", "Hello", "x").ok).toBe(true);
  });

  it("fails both for numbers ending in 98", () => {
    expect(sandboxSend("whatsapp", "+2348000000098", "Hello", "x").ok).toBe(false);
    expect(sandboxSend("sms", "+2348000000098", "Hello", "x").ok).toBe(false);
  });

  it("refuses to send in any mode except sandbox", () => {
    expect(sendingAllowed(undefined)).toBe(true);
    expect(sendingAllowed("sandbox")).toBe(true);
    expect(sendingAllowed("live")).toBe(false);
    expect(sendingAllowed("")).toBe(false);
  });
});

describe("message wording", () => {
  it("fills in the school, first name, time and class", () => {
    expect(
      fillTemplate("{school}: {first_name} ({class}) arrived late at {time}.", {
        school: "Samdeb",
        first_name: "Ada",
        time: "7:52 am",
        class: "JSS 1A",
      }),
    ).toBe("Samdeb: Ada (JSS 1A) arrived late at 7:52 am.");
  });

  it("counts SMS parts of 160 characters", () => {
    expect(smsParts("a".repeat(160))).toBe(1);
    expect(smsParts("a".repeat(161))).toBe(2);
    expect(smsParts("")).toBe(1);
  });
});
