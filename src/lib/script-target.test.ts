import { describe, expect, test } from "vitest";
// The setup scripts' safety check: which database they may write sample data to.
import { refusal } from "../../scripts/target.mjs";

const projectRef = "obkpzcxaamartqkbsoev";

describe("setup scripts choose their database safely", () => {
  test("without --online, only the laptop database", () => {
    expect(refusal({ online: false, url: "http://127.0.0.1:54321", projectRef })).toBeNull();
    expect(refusal({ online: false, url: "http://localhost:54321", projectRef })).toBeNull();
    expect(refusal({ online: false, url: `https://${projectRef}.supabase.co`, projectRef })).toMatch(/laptop/);
    expect(refusal({ online: false, url: "", projectRef })).toMatch(/laptop/);
  });

  test("with --online, only our own Supabase project", () => {
    expect(refusal({ online: true, url: `https://${projectRef}.supabase.co`, projectRef })).toBeNull();
    expect(refusal({ online: true, url: "https://someoneelse.supabase.co", projectRef })).toMatch(/must be/);
    expect(refusal({ online: true, url: "http://127.0.0.1:54321", projectRef })).toMatch(/must be/);
    expect(refusal({ online: true, url: `https://${projectRef}.supabase.co.evil.com`, projectRef })).toMatch(/must be/);
  });

  test("with --online, nothing happens when no project is linked", () => {
    expect(refusal({ online: true, url: `https://${projectRef}.supabase.co`, projectRef: "" })).toMatch(/No linked/);
  });
});
