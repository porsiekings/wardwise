import { classLabel, LEVELS, type Level } from "./students";

// Staff profiles (step 6): who teaches what, and certificates.

export type TeachingRow = { subject_id: string; subject: string; class_id: string; level: Level; arm: string };
export type SubjectTaught = { subjectId: string; subject: string; classIds: string[]; classes: string[] };

const levelOrder = (level: Level) => LEVELS.findIndex((l) => l.value === level);

/** "Mathematics: JSS 1A, JSS 1B": one line per subject, subjects A to Z, classes in school order. */
export function groupTeaching(rows: TeachingRow[]): SubjectTaught[] {
  const bySubject = new Map<string, { subject: string; rows: TeachingRow[] }>();
  for (const r of rows) {
    const entry = bySubject.get(r.subject_id) ?? { subject: r.subject, rows: [] };
    entry.rows.push(r);
    bySubject.set(r.subject_id, entry);
  }
  return [...bySubject.entries()]
    .map(([subjectId, { subject, rows: list }]) => {
      const sorted = [...list].sort((a, b) => levelOrder(a.level) - levelOrder(b.level) || a.arm.localeCompare(b.arm));
      return {
        subjectId,
        subject,
        classIds: sorted.map((r) => r.class_id),
        classes: sorted.map((r) => classLabel(r.level, r.arm)),
      };
    })
    .sort((a, b) => a.subject.localeCompare(b.subject));
}

/** One line for a teacher's home: "Mathematics (JSS 1A, JSS 1B) and Physics (SS 2C)". */
export function teachingSentence(subjects: SubjectTaught[]) {
  const parts = subjects.map((s) => `${s.subject} (${s.classes.join(", ")})`);
  if (parts.length <= 1) return parts[0] ?? "";
  return `${parts.slice(0, -1).join(", ")} and ${parts[parts.length - 1]}`;
}

export const RECORD_KINDS = [
  { value: "degree", label: "Degree or diploma" },
  { value: "teaching", label: "Teaching certificate (TRCN, NCE, PGDE)" },
  { value: "other", label: "Other" },
] as const;
export type RecordKind = (typeof RECORD_KINDS)[number]["value"];
export const recordKindLabel = (kind: string) => RECORD_KINDS.find((k) => k.value === kind)?.label ?? "Other";

/** Certificate documents: a photo or a PDF, up to 5 MB. */
export const RECORD_TYPES: Record<string, string> = {
  "application/pdf": "pdf",
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};
export const RECORD_MAX_BYTES = 5 * 1024 * 1024;

/** What's wrong with the document, in plain English, or null when it's fine (no document is fine). */
export function recordFileProblem(file: unknown): string | null {
  if (!(file instanceof File) || file.size === 0) return null;
  if (!RECORD_TYPES[file.type]) return "Use a PDF or a photo (JPG, PNG or WebP).";
  if (file.size > RECORD_MAX_BYTES) return "That file is bigger than 5 MB. Try a smaller photo or PDF.";
  return null;
}

export function staffRecordPath(schoolId: string, userId: string, type: string) {
  return `${schoolId}/${userId}/${crypto.randomUUID()}.${RECORD_TYPES[type]}`;
}
