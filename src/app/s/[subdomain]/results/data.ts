import "server-only";
import { DEFAULT_GRADING, type Grading } from "@/lib/grading";
import type { requireMember } from "../member";

// Shared reads for academics and results (step 8).

type Client = Awaited<ReturnType<typeof requireMember>>["supabase"];
export type Term = { id: string; number: number; starts_on: string; ends_on: string };

/** The school's grading, or the WAEC defaults when it hasn't been changed. */
export async function loadGrading(supabase: Client): Promise<Grading> {
  const { data } = await supabase.from("grading").select("ca_max, exam_max, bands, show_position, show_ca_early").maybeSingle();
  return (data as Grading | null) ?? DEFAULT_GRADING;
}

/** This school year's terms, in order. */
export async function currentTerms(supabase: Client): Promise<Term[]> {
  const { data: year } = await supabase.from("academic_year").select("id").eq("is_current", true).maybeSingle();
  if (!year) return [];
  const { data } = await supabase.from("term").select("id, number, starts_on, ends_on").eq("academic_year_id", year.id).order("number");
  return (data as Term[] | null) ?? [];
}

/** The term asked for, or today's term, or the last one that has started, or the first. */
export function pickTerm(terms: Term[], asked: unknown, today: string): Term | undefined {
  return (
    terms.find((t) => t.id === asked) ??
    terms.find((t) => t.starts_on <= today && today <= t.ends_on) ??
    [...terms].reverse().find((t) => t.starts_on <= today) ??
    terms[0]
  );
}
