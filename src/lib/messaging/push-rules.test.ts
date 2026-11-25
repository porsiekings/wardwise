import { describe, expect, it } from "vitest";
import { alertPayload, deviceLabel, isGone, practicePush, pushRoute, PRACTICE_PUSH } from "./push-rules";

describe("push alerts in practice mode", () => {
  it("never pushes to a parent with a real phone number", () => {
    expect(pushRoute("+2348031234567", "https://fcm.googleapis.com/fcm/send/abc")).toEqual({
      route: "refused",
      error: "Practice mode only sends to practice numbers (0800 000 ...).",
    });
  });

  it("pushes for real only through the browsers' own push services", () => {
    expect(pushRoute("+2348000000301", "https://fcm.googleapis.com/fcm/send/abc").route).toBe("real");
    expect(pushRoute("+2348000000301", "https://web.push.apple.com/abc").route).toBe("real");
    expect(pushRoute("+2348000000301", "https://wns2-par02p.notify.windows.com/w/?token=abc").route).toBe("real");
    expect(pushRoute("+2348000000301", "https://evil.example.com/fcm.googleapis.com/").route).toBe("refused");
  });

  it("delivers pretend phones without the internet, with test addresses for failures", () => {
    expect(pushRoute("+2348000000301", `${PRACTICE_PUSH}e2e-1`).route).toBe("practice");
    expect(practicePush(`${PRACTICE_PUSH}e2e-1`)).toEqual({ ok: true });
    expect(practicePush(`${PRACTICE_PUSH}fail`)).toMatchObject({ ok: false, gone: false });
    expect(practicePush(`${PRACTICE_PUSH}gone`)).toMatchObject({ ok: false, gone: true });
  });

  it("forgets a phone only when the push service says it's gone for good", () => {
    expect(isGone(410)).toBe(true);
    expect(isGone(404)).toBe(true);
    expect(isGone(429)).toBe(false);
    expect(isGone(undefined)).toBe(false);
  });
});

describe("what the phone shows", () => {
  it("uses the school's name as the title", () => {
    expect(alertPayload("Samdeb: Tobi arrived at school at 7:41 am.")).toEqual({
      title: "Samdeb",
      body: "Tobi arrived at school at 7:41 am.",
      url: "/home",
    });
  });

  it("falls back to Wardwise when a school's wording has no name first", () => {
    expect(alertPayload("Tobi arrived at 7:41 am.")).toEqual({ title: "Wardwise", body: "Tobi arrived at 7:41 am.", url: "/home" });
  });

  it("names the phone in plain words", () => {
    expect(deviceLabel("Mozilla/5.0 (Linux; Android 14; itel A70) Chrome/131")).toBe("Android phone");
    expect(deviceLabel("Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)")).toBe("iPhone");
    expect(deviceLabel("Mozilla/5.0 (Windows NT 10.0; Win64; x64)")).toBe("Windows computer");
    expect(deviceLabel("")).toBe("Phone");
  });
});
