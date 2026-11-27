import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { ActionButton } from "@/components/action-button";
import { EmptyState, Pill, SectionTitle } from "@/components/app";
import { Sheet, Toast } from "@/components/app-client";
import { ChartIcon } from "@/components/icons";
import { Bone, Loading } from "@/components/skeleton";
import { cardClass, chipButtonClass, primaryButtonClass } from "@/components/ui";
import { ordinal, scoreText, suggestPrincipalComment, suggestRecommendation, suggestTeacherComment, termName } from "@/lib/grading";
import { isPeopleManager } from "@/lib/roles";
import { classLabel, type Level } from "@/lib/students";
import { lagosToday } from "../../reports/report-query";
import { requireMember, schoolOrNotFound } from "../../member";
import { SchoolShell } from "../../school-shell";
import { publishResults } from "../actions";
import { currentTerms, pickTerm } from "../data";
import { NoteForm } from "../result-forms";

// One class's result for a term (step 8): each pupil's average, position and attendance, with the
// class teacher's comment and recommendation and the principal's comment, suggested from the scores.
export default function ClassResultPage(props: PageProps<"/s/[subdomain]/results/[classId]">) {
  return (
    <Suspense
      fallback={
        <Loading label="Loading the class result">
          <div className="app-hero h-48" />
          <div className="mx-auto -mt-16 w-full max-w-6xl px-4 sm:px-6 lg:px-10">
            <Bone className="h-80 w-full rounded-[28px]" />
          </div>
        </Loading>
      }
    >
      <ClassResult params={props.params} searchParams={props.searchParams} />
    </Suspense>
  );
}

type Summary = {
  student_id: string;
  full_name: string;
  subjects: number;
  average: number | null;
  place: number | null;
  out_of: number | null;
  school_days: number;
  present: number;
  teacher_comment: string | null;
  recommendation: string | null;
  principal_comment: string | null;
};
type Line = { student_id: string; subject: string; total: number; grade: string };

async function ClassResult({
  params,
  searchParams,
}: {
  params: Promise<{ subdomain: string; classId: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [{ subdomain, classId }, query] = await Promise.all([params, searchParams]);
  if (!/^[0-9a-f-]{36}$/.test(classId)) redirect("/results");
  const school = await schoolOrNotFound(subdomain);
  const { supabase, me } = await requireMember(subdomain);
  const terms = await currentTerms(supabase);
  const term = pickTerm(terms, query.term, lagosToday());
  const { data: klass } = await supabase.from("class").select("id, level, arm, class_teacher_id").eq("id", classId).maybeSingle();
  const c = klass as { id: string; level: Level; arm: string; class_teacher_id: string | null } | null;
  const manager = isPeopleManager(me.role);
  if (!c || !term || !(manager || c.class_teacher_id === me.user_id)) redirect("/results");

  const [{ data: sums }, { data: lines }, { data: released }] = await Promise.all([
    supabase.rpc("class_results", { p_term: term.id, p_class: c.id }),
    supabase.rpc("class_result_lines", { p_term: term.id, p_class: c.id }),
    supabase.from("result_release").select("published_at").eq("term_id", term.id).eq("class_id", c.id).maybeSingle(),
  ]);
  const pupils = (sums as Summary[] | null) ?? [];
  const byPupil = (id: string) => ((lines as Line[] | null) ?? []).filter((l) => l.student_id === id);
  const label = classLabel(c.level, c.arm);
  const published = !!released;
  const back = `/results/${c.id}?term=${term.id}`;
  const saved = query.saved === "published" ? "Published. Pupils and their parents can see this result now." : undefined;

  return (
    <SchoolShell
      school={school}
      me={me}
      current="results"
      title={`${label} results`}
      subtitle={termName(term.number)}
      back={{ href: manager ? `/results?term=${term.id}` : "/home", label: manager ? "Back to results" : "Back to home" }}
      wide
      actions={
        manager && !published ? (
          <Sheet
            label="Publish"
            title={`Publish ${label}'s ${termName(term.number)} result?`}
            description="Each pupil's result shows to them and their parents at once, and parents with alerts on get a notification. You can still correct a score afterwards."
            triggerClass={`${primaryButtonClass} w-auto`}
          >
            <ActionButton action={publishResults.bind(null, term.id, c.id, back)} label={`Publish ${label}`} pendingLabel="Publishing…" className={primaryButtonClass} />
          </Sheet>
        ) : undefined
      }
    >
      {saved && <Toast message={saved} />}
      <SectionTitle action={<Pill tone={published ? "blue" : "grey"}>{published ? "Published" : "Not published yet"}</Pill>}>
        {`${pupils.length} ${pupils.length === 1 ? "pupil" : "pupils"}`}
      </SectionTitle>
      {pupils.length === 0 ? (
        <div className={cardClass}>
          <EmptyState title="No pupils in this class" icon={<ChartIcon />}>
            Pupils show here once they&apos;re added to {label}.
          </EmptyState>
        </div>
      ) : (
        <ul className="grid gap-3 lg:grid-cols-2">
          {pupils.map((p) => {
            const subjects = byPupil(p.student_id);
            const weak = subjects.filter((s) => s.total < 50).map((s) => s.subject);
            const avg = p.average === null ? null : Number(p.average);
            return (
              <li key={p.student_id} className={cardClass}>
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h3 className="text-heading font-bold [overflow-wrap:anywhere]">{p.full_name}</h3>
                    <p className="text-caption text-ink-muted">
                      {p.subjects ? `${p.subjects} ${p.subjects === 1 ? "subject" : "subjects"}` : "No scores yet"} · present {p.present} of {p.school_days} days
                    </p>
                  </div>
                  <div className="shrink-0 text-right">
                    <b className="block font-display text-[26px] font-extrabold leading-none">{avg === null ? "–" : `${scoreText(avg)}%`}</b>
                    <span className="text-caption font-bold text-ink-muted">{p.place ? `${ordinal(p.place)} of ${p.out_of}` : "average"}</span>
                  </div>
                </div>
                {subjects.length > 0 && (
                  <p className="mt-3 flex flex-wrap gap-1.5">
                    {subjects.map((s) => (
                      <span key={s.subject} className="rounded-full bg-surface-sunk px-2.5 py-1 text-caption">
                        {s.subject} <b>{s.grade}</b>
                      </span>
                    ))}
                  </p>
                )}
                <div className="mt-4 flex flex-wrap gap-2">
                  <Sheet label="Comments" title={`${p.full_name}: comments`} triggerClass={chipButtonClass}>
                    <div className="grid gap-6">
                      {(manager || c.class_teacher_id === me.user_id) && (
                        <>
                          <NoteForm term={term.id} student={p.student_id} which="teacher" label="Class teacher's comment" value={p.teacher_comment} suggestion={suggestTeacherComment(avg)} max={400} />
                          <NoteForm
                            term={term.id}
                            student={p.student_id}
                            which="recommendation"
                            label="Recommendation"
                            value={p.recommendation}
                            suggestion={suggestRecommendation({ average: avg, weakSubjects: weak, term: term.number, level: c.level, arm: c.arm })}
                            max={200}
                          />
                        </>
                      )}
                      {manager && (
                        <NoteForm term={term.id} student={p.student_id} which="principal" label="Principal's comment" value={p.principal_comment} suggestion={suggestPrincipalComment(avg)} max={400} />
                      )}
                    </div>
                  </Sheet>
                  <Link href={`/children/${p.student_id}/results/${term.id}`} className={chipButtonClass}>
                    See the result
                  </Link>
                </div>
                <p className="mt-2 text-caption text-ink-muted">
                  {[p.teacher_comment ? "Comment written" : "No comment yet", p.recommendation ? "recommendation written" : null, p.principal_comment ? "principal's comment written" : null]
                    .filter(Boolean)
                    .join(" · ")}
                </p>
              </li>
            );
          })}
        </ul>
      )}
    </SchoolShell>
  );
}
