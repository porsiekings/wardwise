import { LEVELS, classLabel, type Level } from "./students";

// Academics and results (step 8): grades, positions and the suggested comments. The database
// works out every result (platform.result_lines/result_summaries); these only label and suggest.

export type Band = { grade: string; min: number; remark: string };
export type Grading = { ca_max: number; exam_max: number; bands: Band[]; show_position: boolean; show_ca_early: boolean };

export const WAEC: Band[] = [
  { grade: "A1", min: 75, remark: "Excellent" },
  { grade: "B2", min: 70, remark: "Very good" },
  { grade: "B3", min: 65, remark: "Good" },
  { grade: "C4", min: 60, remark: "Credit" },
  { grade: "C5", min: 55, remark: "Credit" },
  { grade: "C6", min: 50, remark: "Credit" },
  { grade: "D7", min: 45, remark: "Pass" },
  { grade: "E8", min: 40, remark: "Pass" },
  { grade: "F9", min: 0, remark: "Fail" },
];
export const DEFAULT_GRADING: Grading = { ca_max: 40, exam_max: 60, bands: WAEC, show_position: true, show_ca_early: true };

/** The band a total falls in (the same rule as the database's band_for). */
export function bandFor(bands: Band[], total: number): Band | undefined {
  return [...bands].sort((a, b) => b.min - a.min).find((b) => b.min <= total);
}

/** 1st, 2nd, 3rd, 4th, 11th, 12th, 13th, 21st, 22nd... */
export function ordinal(n: number) {
  const tens = n % 100;
  if (tens >= 11 && tens <= 13) return `${n}th`;
  return `${n}${({ 1: "st", 2: "nd", 3: "rd" } as Record<number, string>)[n % 10] ?? "th"}`;
}

export const TERM_NAMES = ["", "First term", "Second term", "Third term"];
export const termName = (n: number) => TERM_NAMES[n] ?? `Term ${n}`;

/** "45.5" -> "45.5", 45 -> "45": scores without needless decimals. */
export const scoreText = (n: number | null | undefined) => (n === null || n === undefined ? "–" : String(Number(n)));

/** The class a pupil moves up to after third term, or null after SS 3. */
export function nextClass(level: Level, arm: string) {
  const i = LEVELS.findIndex((l) => l.value === level);
  return i >= 0 && i < LEVELS.length - 1 ? classLabel(LEVELS[i + 1].value, arm) : null;
}

/** A first draft of the class teacher's comment, from the average. The teacher edits it. */
export function suggestTeacherComment(average: number | null) {
  if (average === null) return "";
  if (average >= 75) return "An excellent result. Keep it up.";
  if (average >= 65) return "A very good result. Well done.";
  if (average >= 50) return "A good effort. Aim higher next term.";
  if (average >= 40) return "A fair result. More hard work is needed.";
  return "A weak result. Needs serious effort and support at home.";
}

/** A first draft of the principal's comment, from the average. */
export function suggestPrincipalComment(average: number | null) {
  if (average === null) return "";
  if (average >= 70) return "Outstanding. We are proud of you.";
  if (average >= 50) return "Good work. Keep improving.";
  if (average >= 40) return "You can do better. Work harder next term.";
  return "Below expectations. The school will support you to improve.";
}

/**
 * A first draft of the recommendation, from performance: in third term, promotion (or repeating
 * when the average is below 40); otherwise the subjects that need help (below 50), or praise.
 */
export function suggestRecommendation({
  average,
  weakSubjects,
  term,
  level,
  arm,
}: {
  average: number | null;
  weakSubjects: string[];
  term: number;
  level: Level;
  arm: string;
}) {
  if (average === null) return "";
  const help = weakSubjects.length ? `Needs extra help in ${listOf(weakSubjects)}.` : "";
  if (term === 3) {
    if (average < 40) return `Advised to repeat the class.${help ? ` ${help}` : ""}`;
    const next = nextClass(level, arm);
    return `${next ? `Promoted to ${next}.` : "Completed SS 3."}${help ? ` ${help}` : ""}`;
  }
  return help || (average >= 65 ? "Keep up the good work." : "Steady progress. Keep working hard.");
}

/** "Mathematics", "Mathematics and Physics", "Mathematics, Physics and Chemistry". */
export function listOf(items: string[]) {
  if (items.length <= 1) return items[0] ?? "";
  return `${items.slice(0, -1).join(", ")} and ${items[items.length - 1]}`;
}
