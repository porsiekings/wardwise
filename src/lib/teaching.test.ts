import { describe, expect, it } from "vitest";
import { describe as sentence, type Entry } from "../app/s/[subdomain]/audit/describe";
import { groupTeaching, recordFileProblem, recordKindLabel, teachingSentence } from "./teaching";

const row = (subject: string, level: "jss1" | "jss2" | "ss2", arm: string) => ({
  subject_id: subject.toLowerCase(),
  subject,
  class_id: `${level}${arm}`,
  level,
  arm,
});

describe("who teaches what", () => {
  it("shows one line per subject, A to Z, with classes in school order", () => {
    const lines = groupTeaching([row("Physics", "ss2", "C"), row("Mathematics", "jss2", "A"), row("Mathematics", "jss1", "B"), row("Mathematics", "jss1", "A")]);
    expect(lines.map((l) => `${l.subject}: ${l.classes.join(", ")}`)).toEqual(["Mathematics: JSS 1A, JSS 1B, JSS 2A", "Physics: SS 2C"]);
  });

  it("says it in one sentence for the teacher's home", () => {
    expect(teachingSentence(groupTeaching([row("Mathematics", "jss1", "A")]))).toBe("Mathematics (JSS 1A)");
    expect(teachingSentence(groupTeaching([row("Mathematics", "jss1", "A"), row("Physics", "ss2", "C")]))).toBe(
      "Mathematics (JSS 1A) and Physics (SS 2C)",
    );
    expect(teachingSentence([])).toBe("");
  });
});

describe("certificates", () => {
  it("accepts a PDF or a photo up to 5 MB, or no document", () => {
    expect(recordFileProblem(null)).toBeNull();
    expect(recordFileProblem(new File(["x"], "c.pdf", { type: "application/pdf" }))).toBeNull();
    expect(recordFileProblem(new File(["x"], "c.docx", { type: "application/msword" }))).toBe("Use a PDF or a photo (JPG, PNG or WebP).");
    expect(recordFileProblem(new File([new Uint8Array(5 * 1024 * 1024 + 1)], "big.pdf", { type: "application/pdf" }))).toMatch(/bigger than 5 MB/);
  });

  it("names the kinds in plain words", () => {
    expect(recordKindLabel("teaching")).toBe("Teaching certificate (TRCN, NCE, PGDE)");
    expect(recordKindLabel("anything")).toBe("Other");
  });
});

describe("the audit log tells what happened to profiles", () => {
  const entry = (action: string, details: Entry["details"] = {}): Entry => ({
    id: 1,
    at: "2026-11-26T09:00:00Z",
    actor_name: "Adaeze Okafor",
    by_platform_owner: false,
    action,
    target_name: "Tayo Bello",
    details,
  });

  it("writes each step as a sentence", () => {
    expect(sentence(entry("teaching_set", { subject: "Mathematics", classes: "JSS 1A, JSS 1B" }))).toBe(
      "Adaeze Okafor gave Tayo Bello Mathematics in JSS 1A, JSS 1B",
    );
    expect(sentence(entry("staff_records_viewed"))).toBe("Adaeze Okafor looked at Tayo Bello's certificates");
    expect(sentence(entry("staff_record_opened", { title: "B.Ed. Mathematics" }))).toBe(
      'Adaeze Okafor opened Tayo Bello\'s certificate "B.Ed. Mathematics"',
    );
    expect(sentence(entry("staff_records_deleted", { count: 2 }))).toBe("Adaeze Okafor deleted all 2 certificates of Tayo Bello, who has left");
    expect(sentence(entry("subject_renamed", { was: "ICT", subject: "Computer Studies" }))).toBe(
      "Adaeze Okafor renamed the subject ICT to Computer Studies",
    );
  });
});
