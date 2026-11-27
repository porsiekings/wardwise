import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { ActionButton } from "@/components/action-button";
import { EmptyState, IconTile, Pill, Row, RowList, SectionTitle } from "@/components/app";
import { Sheet, Toast } from "@/components/app-client";
import { ChartIcon, ClassesIcon } from "@/components/icons";
import { Bone, Loading } from "@/components/skeleton";
import { cardClass, primaryButtonClass } from "@/components/ui";
import { termName } from "@/lib/grading";
import { isPeopleManager } from "@/lib/roles";
import { classLabel, type Level } from "@/lib/students";
import { lagosToday } from "../reports/report-query";
import { requireMember, schoolOrNotFound } from "../member";
import { SchoolShell } from "../school-shell";
import { publishResults } from "./actions";
import { currentTerms, pickTerm } from "./data";

// Results (step 8): for each class, how far scores have got, and publishing. The proprietor and
// admins see every class; a class teacher goes straight to their own class.
export default function ResultsPage(props: PageProps<"/s/[subdomain]/results">) {
  return (
    <Suspense
      fallback={
        <Loading label="Loading results">
          <div className="app-hero h-48" />
          <div className="mx-auto -mt-16 w-full max-w-6xl px-4 sm:px-6 lg:px-10">
            <Bone className="h-80 w-full rounded-[28px]" />
          </div>
        </Loading>
      }
    >
      <Results params={props.params} searchParams={props.searchParams} />
    </Suspense>
  );
}

async function Results({
  params,
  searchParams,
}: {
  params: Promise<{ subdomain: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [{ subdomain }, query] = await Promise.all([params, searchParams]);
  const school = await schoolOrNotFound(subdomain);
  const { supabase, me } = await requireMember(subdomain);
  const terms = await currentTerms(supabase);
  const term = pickTerm(terms, query.term, lagosToday());
  const { data: year } = await supabase.from("academic_year").select("id").eq("is_current", true).maybeSingle();
  const { data: classRows } = year
    ? await supabase.from("class").select("id, level, arm, class_teacher_id").eq("academic_year_id", year.id).order("level").order("arm")
    : { data: [] };
  const allClasses = (classRows as { id: string; level: Level; arm: string; class_teacher_id: string | null }[] | null) ?? [];

  if (!isPeopleManager(me.role)) {
    const mine = allClasses.filter((c) => c.class_teacher_id === me.user_id);
    if (me.role === "teacher" && mine.length === 1) redirect(`/results/${mine[0].id}${term ? `?term=${term.id}` : ""}`);
    if (me.role !== "teacher" || mine.length === 0) redirect("/home");
  }
  const manager = isPeopleManager(me.role);
  const classes = manager ? allClasses : allClasses.filter((c) => c.class_teacher_id === me.user_id);

  if (!term) {
    return (
      <SchoolShell school={school} me={me} current="results" title="Results" wide>
        <div className={cardClass}>
          <EmptyState title="No terms set yet" icon={<ChartIcon />}>
            Set this year&apos;s terms on the Classes page first.
          </EmptyState>
        </div>
      </SchoolShell>
    );
  }

  const ids = classes.map((c) => c.id);
  const [{ data: pupils }, { data: teaching }, { data: scores }, { data: releases }] = await Promise.all([
    ids.length ? supabase.from("student").select("class_id").in("class_id", ids).eq("status", "active") : Promise.resolve({ data: [] }),
    ids.length ? supabase.from("teaching").select("subject_id, class_id").in("class_id", ids) : Promise.resolve({ data: [] }),
    ids.length
      ? supabase.from("score").select("class_id, subject_id, ca, exam").eq("term_id", term.id).in("class_id", ids)
      : Promise.resolve({ data: [] }),
    supabase.from("result_release").select("class_id, published_at").eq("term_id", term.id),
  ]);
  const count = <T extends { class_id: string }>(rows: T[] | null, id: string) => (rows ?? []).filter((r) => r.class_id === id).length;
  const subjectsOf = (id: string) => new Set(((teaching as { class_id: string; subject_id: string }[] | null) ?? []).filter((t) => t.class_id === id).map((t) => t.subject_id)).size;
  const complete = (id: string) =>
    ((scores as { class_id: string; ca: number | null; exam: number | null }[] | null) ?? []).filter((s) => s.class_id === id && s.ca != null && s.exam != null).length;
  const published = new Set(((releases as { class_id: string }[] | null) ?? []).map((r) => r.class_id));
  const unpublished = classes.filter((c) => !published.has(c.id));
  const back = `/results?term=${term.id}`;
  const saved = query.saved === "published" ? `${Number(query.count) || 0} ${Number(query.count) === 1 ? "class" : "classes"} published. Families can see the results now.` : undefined;

  return (
    <SchoolShell
      school={school}
      me={me}
      current="results"
      title="Results"
      subtitle={`${termName(term.number)}: scores entered, comments and publishing`}
      wide
      hero={
        terms.length > 1 ? (
          <nav aria-label="Term" className="flex flex-wrap gap-2">
            {terms.map((t) => (
              <Link
                key={t.id}
                href={`/results?term=${t.id}`}
                aria-current={t.id === term.id ? "page" : undefined}
                className={`inline-flex min-h-12 items-center rounded-[14px] px-4 font-bold ${t.id === term.id ? "bg-white text-ink" : "bg-white/15 text-white hover:bg-white/25"}`}
              >
                {termName(t.number)}
              </Link>
            ))}
          </nav>
        ) : undefined
      }
    >
      {saved && <Toast message={saved} />}
      <SectionTitle
        action={
          manager && unpublished.length > 1 ? (
            <Sheet
              label="Publish all"
              title={`Publish every class's ${termName(term.number)} result?`}
              description="Every pupil's result shows to them and their parents at once, and parents with alerts on get a notification. You can still correct a score afterwards."
              triggerClass={primaryButtonClass.replace("w-full", "w-auto")}
            >
              <ActionButton action={publishResults.bind(null, term.id, null, back)} label="Publish all classes" pendingLabel="Publishing…" className={primaryButtonClass} />
            </Sheet>
          ) : undefined
        }
      >
        Classes
      </SectionTitle>
      {classes.length === 0 ? (
        <div className={cardClass}>
          <EmptyState title="No classes yet" icon={<ClassesIcon />}>
            Add this year&apos;s classes on the Classes page.
          </EmptyState>
        </div>
      ) : (
        <RowList>
          {classes.map((c) => {
            const n = count(pupils as { class_id: string }[] | null, c.id);
            const subjects = subjectsOf(c.id);
            const done = complete(c.id);
            const expected = n * subjects;
            const label = classLabel(c.level, c.arm);
            return (
              <Row
                key={c.id}
                href={`/results/${c.id}?term=${term.id}`}
                lead={
                  <IconTile tone={published.has(c.id) ? "blue" : "brand"}>
                    <ClassesIcon />
                  </IconTile>
                }
                title={label}
                detail={`${n} ${n === 1 ? "pupil" : "pupils"} · ${subjects} ${subjects === 1 ? "subject" : "subjects"} · ${expected ? `${done} of ${expected} scores in` : "no subjects given yet"}`}
                trail={<Pill tone={published.has(c.id) ? "blue" : done && done >= expected ? "brand" : "grey"}>{published.has(c.id) ? "Published" : done && done >= expected ? "Ready" : "In progress"}</Pill>}
              />
            );
          })}
        </RowList>
      )}
    </SchoolShell>
  );
}
