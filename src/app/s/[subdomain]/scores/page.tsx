import { redirect } from "next/navigation";
import { Suspense } from "react";
import { EmptyState, Pill, SectionTitle } from "@/components/app";
import { ClassesIcon } from "@/components/icons";
import { Bone, Loading } from "@/components/skeleton";
import { cardClass, inputClass, primaryButtonClass } from "@/components/ui";
import { termName } from "@/lib/grading";
import { isPeopleManager } from "@/lib/roles";
import { classLabel, type Level } from "@/lib/students";
import { lagosToday } from "../reports/report-query";
import { requireMember, schoolOrNotFound } from "../member";
import { currentTerms, loadGrading, pickTerm } from "../results/data";
import { ScoreRow } from "../results/result-forms";
import { SchoolShell } from "../school-shell";

// Scores (step 8): a subject teacher enters CA and exam for their own subject in their own class.
// The proprietor and admins may enter any. Leaving a box saves that pupil.
export default function ScoresPage(props: PageProps<"/s/[subdomain]/scores">) {
  return (
    <Suspense
      fallback={
        <Loading label="Loading the score sheet">
          <div className="app-hero h-48" />
          <div className="mx-auto -mt-16 w-full max-w-3xl px-4 sm:px-6 lg:px-10">
            <Bone className="h-80 w-full rounded-[28px]" />
          </div>
        </Loading>
      }
    >
      <Scores params={props.params} searchParams={props.searchParams} />
    </Suspense>
  );
}

type Pair = { subject_id: string; class_id: string; subject: string; label: string };

async function Scores({
  params,
  searchParams,
}: {
  params: Promise<{ subdomain: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [{ subdomain }, query] = await Promise.all([params, searchParams]);
  const school = await schoolOrNotFound(subdomain);
  const { supabase, me } = await requireMember(subdomain);
  if (me.role !== "teacher" && !isPeopleManager(me.role)) redirect("/home");
  const manager = isPeopleManager(me.role);

  const [terms, grading] = await Promise.all([currentTerms(supabase), loadGrading(supabase)]);
  const term = pickTerm(terms, query.term, lagosToday());

  // My subject-and-class pairs (teachers), or every pair anyone teaches plus each class's subjects (office).
  const { data: year } = await supabase.from("academic_year").select("id").eq("is_current", true).maybeSingle();
  const [{ data: classRows }, { data: subjectRows }, { data: teachingRows }] = await Promise.all([
    year ? supabase.from("class").select("id, level, arm").eq("academic_year_id", year.id).order("level").order("arm") : Promise.resolve({ data: [] }),
    supabase.from("subject").select("id, name").order("name"),
    manager ? supabase.from("teaching").select("subject_id, class_id") : supabase.from("teaching").select("subject_id, class_id").eq("teacher_id", me.user_id),
  ]);
  const classes = new Map(((classRows as { id: string; level: Level; arm: string }[] | null) ?? []).map((c) => [c.id, c]));
  const subjects = new Map(((subjectRows as { id: string; name: string }[] | null) ?? []).map((s) => [s.id, s.name]));
  const seen = new Set<string>();
  const pairs: Pair[] = ((teachingRows as { subject_id: string; class_id: string }[] | null) ?? [])
    .filter((t) => classes.has(t.class_id) && subjects.has(t.subject_id))
    .filter((t) => !seen.has(`${t.subject_id}:${t.class_id}`) && seen.add(`${t.subject_id}:${t.class_id}`))
    .map((t) => {
      const c = classes.get(t.class_id)!;
      return { subject_id: t.subject_id, class_id: t.class_id, subject: subjects.get(t.subject_id)!, label: classLabel(c.level, c.arm) };
    })
    .sort((a, b) => a.subject.localeCompare(b.subject) || a.label.localeCompare(b.label));
  const askedPair = typeof query.pair === "string" ? query.pair : "";
  const pair = pairs.find((p) => `${p.subject_id}:${p.class_id}` === askedPair) ?? pairs[0];

  const picker = terms.length > 0 && pairs.length > 0 && (
    <form action="/scores" className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_12rem_auto] sm:items-end">
      <label className="block font-bold text-on-brand">
        Subject and class
        <select name="pair" defaultValue={pair ? `${pair.subject_id}:${pair.class_id}` : ""} className={`${inputClass} border-white`}>
          {pairs.map((p) => (
            <option key={`${p.subject_id}:${p.class_id}`} value={`${p.subject_id}:${p.class_id}`}>
              {p.subject}, {p.label}
            </option>
          ))}
        </select>
      </label>
      <label className="block font-bold text-on-brand">
        Term
        <select name="term" defaultValue={term?.id} className={`${inputClass} border-white`}>
          {terms.map((t) => (
            <option key={t.id} value={t.id}>
              {termName(t.number)}
            </option>
          ))}
        </select>
      </label>
      <button type="submit" className={`${primaryButtonClass} sm:w-auto`}>
        Open
      </button>
    </form>
  );

  if (!term || !pair) {
    return (
      <SchoolShell school={school} me={me} current="scores" title="Scores">
        <div className={cardClass}>
          <EmptyState title={!term ? "No terms set yet" : "No subjects to score yet"} icon={<ClassesIcon />}>
            {!term
              ? "The school office sets this year's terms on the Classes page first."
              : manager
                ? "Give teachers their subjects and classes on their profile, under People. Then scores can be entered here."
                : "The proprietor or a school admin gives you your subjects and classes. They'll show here."}
          </EmptyState>
        </div>
      </SchoolShell>
    );
  }

  // A subject teacher may not lead this class, so the pupils' names come with the score sheet itself.
  const [{ data: sheet }, { data: released }] = await Promise.all([
    supabase.rpc("score_sheet", { p_term: term.id, p_subject: pair.subject_id, p_class: pair.class_id }),
    supabase.from("result_release").select("published_at").eq("term_id", term.id).eq("class_id", pair.class_id).maybeSingle(),
  ]);
  const rows = (sheet as { student_id: string; full_name: string; ca: number | null; exam: number | null }[] | null) ?? [];
  const pupils = rows.map((r) => ({ id: r.student_id, full_name: r.full_name }));
  const scores = new Map(rows.map((r) => [r.student_id, r]));
  const published = !!released;
  const locked = published && !manager;
  const entered = pupils.filter((p) => scores.get(p.id)?.ca != null && scores.get(p.id)?.exam != null).length;

  return (
    <SchoolShell
      school={school}
      me={me}
      current="scores"
      title="Scores"
      subtitle={`${pair.subject}, ${pair.label}, ${termName(term.number)}`}
      hero={picker}
    >
      <SectionTitle action={<Pill tone={published ? "blue" : entered === pupils.length && pupils.length ? "brand" : "gold"}>{published ? "Published" : `${entered} of ${pupils.length} done`}</Pill>}>
        {`CA out of ${grading.ca_max}, exam out of ${grading.exam_max}`}
      </SectionTitle>
      {locked && (
        <p className={`${cardClass} mb-3 text-body`}>This result is published. To correct a score, ask the proprietor or a school admin.</p>
      )}
      {published && manager && (
        <p className={`${cardClass} mb-3 text-body`}>This result is published. Any change you make now shows to families at once, and is recorded in the audit log.</p>
      )}
      {pupils.length === 0 ? (
        <div className={cardClass}>
          <EmptyState title="No pupils in this class" icon={<ClassesIcon />}>
            Pupils show here once they&apos;re added to {pair.label}.
          </EmptyState>
        </div>
      ) : (
        <section aria-label="Score sheet" className={`${cardClass} p-1.5`}>
          <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_4rem] gap-2 px-3 pb-1 pt-3 text-caption font-bold text-ink-muted sm:grid-cols-[minmax(0,1fr)_6rem_6rem_6rem]" aria-hidden>
            <span className="hidden sm:block">Pupil</span>
            <span className="text-center">CA /{grading.ca_max}</span>
            <span className="text-center">Exam /{grading.exam_max}</span>
            <span className="text-center">Total</span>
          </div>
          <ul>
            {pupils.map((p) => (
              <ScoreRow
                key={`${term.id}-${pair.subject_id}-${p.id}`}
                term={term.id}
                subject={pair.subject_id}
                klass={pair.class_id}
                student={p.id}
                name={p.full_name}
                ca={scores.get(p.id)?.ca ?? null}
                exam={scores.get(p.id)?.exam ?? null}
                caMax={grading.ca_max}
                examMax={grading.exam_max}
                bands={grading.bands}
                locked={locked}
              />
            ))}
          </ul>
        </section>
      )}
      <p className="mt-3 px-1 text-caption text-ink-muted">Each pupil is saved when you move on to the next. Leave a box empty if there&apos;s no score yet.</p>
    </SchoolShell>
  );
}
