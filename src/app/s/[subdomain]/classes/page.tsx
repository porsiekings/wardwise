import { Suspense } from "react";
import { Bone, CardListSkeleton, Loading } from "@/components/skeleton";
import { cardClass } from "@/components/ui";
import { classLabel } from "@/lib/students";
import { SchoolShell } from "../school-shell";
import { SavedNotice, showDate } from "../students/parts";
import { currentClasses, requireRecordsManager } from "../students/records";
import { AddAllClasses, AddClassForm, ClassList } from "./class-list";
import { YearForm } from "./year-form";

const SAVED: Record<string, string> = {
  year: "School year saved.",
  class: "Class added.",
  classes: "Classes added.",
  removed: "Class removed.",
};

export default function ClassesPage(props: PageProps<"/s/[subdomain]/classes">) {
  return (
    <Suspense
      fallback={
        <Loading label="Loading classes">
          <div className="h-28 bg-line motion-safe:animate-pulse" />
          <div className="mx-auto mt-10 w-full max-w-2xl px-4 sm:px-6">
            <Bone className="h-7 w-40" />
            <Bone className="mt-6 h-28 w-full rounded-[12px]" />
            <CardListSkeleton count={4} cardHeight="h-[76px]" />
          </div>
        </Loading>
      }
    >
      <Classes params={props.params} searchParams={props.searchParams} />
    </Suspense>
  );
}

/** Suggests this year's name: a Nigerian school year starts in September. */
function suggestedYear() {
  const now = new Date();
  const y = now.getMonth() >= 7 ? now.getFullYear() : now.getFullYear() - 1;
  return { name: `${y}/${y + 1}`, starts_on: `${y}-09-07`, ends_on: `${y + 1}-07-23` };
}

async function Classes({
  params,
  searchParams,
}: {
  params: Promise<{ subdomain: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [{ subdomain }, query] = await Promise.all([params, searchParams]);
  const { supabase, me, school } = await requireRecordsManager(subdomain);
  const { year, classes } = await currentClasses(supabase);

  const [{ data: terms }, { data: teachers }, { data: students }] = await Promise.all([
    year
      ? supabase.from("term").select("number, starts_on, ends_on").eq("academic_year_id", year.id).order("number")
      : Promise.resolve({ data: [] }),
    supabase.from("school_member").select("user_id, full_name").eq("role", "teacher").eq("status", "active").order("full_name"),
    supabase.from("student").select("class_id").eq("status", "active"),
  ]);
  const counts = new Map<string, number>();
  for (const s of (students as { class_id: string | null }[] | null) ?? []) {
    if (s.class_id) counts.set(s.class_id, (counts.get(s.class_id) ?? 0) + 1);
  }
  const termRows = (terms as { number: number; starts_on: string; ends_on: string }[] | null) ?? [];

  return (
    <SchoolShell school={school} me={me} current="classes">
      <h1 className="text-title font-bold">Classes</h1>
      <p className="mt-2 text-body text-ink-muted">The school year, its terms, and every class with its class teacher.</p>
      <SavedNotice messages={SAVED} saved={query.saved} />

      {!year ? (
        <section className={`${cardClass} mt-6`}>
          <h2 className="text-heading font-bold">Set up your school year</h2>
          <p className="mt-2 text-body text-ink-muted">Start here. Classes and students belong to a school year.</p>
          <YearForm initial={{ ...suggestedYear(), terms: [] }} />
        </section>
      ) : (
        <>
          <section className={`${cardClass} mt-6`}>
            <h2 className="text-heading font-bold">School year {year.name}</h2>
            <p className="mt-1 text-body text-ink-muted">
              {showDate(year.starts_on)} to {showDate(year.ends_on)}
            </p>
            {termRows.length > 0 && (
              <ul className="mt-3 space-y-1 text-body">
                {termRows.map((t) => (
                  <li key={t.number}>
                    <strong>{["First", "Second", "Third"][t.number - 1]} term:</strong> {showDate(t.starts_on)} to{" "}
                    {showDate(t.ends_on)}
                  </li>
                ))}
              </ul>
            )}
            <details className="mt-3">
              <summary className="inline-flex min-h-12 cursor-pointer items-center font-bold underline underline-offset-4">
                {termRows.length ? "Change the dates" : "Add the term dates"}
              </summary>
              <YearForm initial={{ ...year, terms: termRows }} yearId={year.id} />
            </details>
          </section>

          <h2 className="mt-10 text-heading font-bold">Classes this year</h2>
          {classes.length === 0 ? (
            <AddAllClasses yearId={year.id} />
          ) : (
            <ClassList
              classes={classes.map((c) => ({
                id: c.id,
                label: classLabel(c.level, c.arm),
                teacherId: c.class_teacher_id,
                students: counts.get(c.id) ?? 0,
              }))}
              teachers={(teachers as { user_id: string; full_name: string }[] | null) ?? []}
            />
          )}
          <AddClassForm yearId={year.id} />
        </>
      )}
    </SchoolShell>
  );
}
