import { redirect } from "next/navigation";
import { Suspense } from "react";
import { EmptyState, IconTile, Pill, Row, RowList, SectionTitle } from "@/components/app";
import Link from "next/link";
import { Toast } from "@/components/app-client";
import { CameraIcon, ChartIcon } from "@/components/icons";
import { Bone, Loading } from "@/components/skeleton";
import { cardClass } from "@/components/ui";
import { scoreText, termName } from "@/lib/grading";
import { isFamilyRole } from "@/lib/roles";
import { requireMember, schoolOrNotFound } from "../../member";
import { loadGrading } from "../../results/data";
import { heroButtonClass, SchoolShell } from "../../school-shell";

// A child's academics (step 8): for their parent, the student themselves, their class teacher or
// the office. Each published term result, and CA scores so far when the school shares them.
export default function ChildPage(props: PageProps<"/s/[subdomain]/children/[studentId]">) {
  return (
    <Suspense
      fallback={
        <Loading label="Loading academics">
          <div className="app-hero h-48" />
          <div className="mx-auto -mt-16 w-full max-w-3xl px-4 sm:px-6 lg:px-10">
            <Bone className="h-72 w-full rounded-[28px]" />
          </div>
        </Loading>
      }
    >
      <Child params={props.params} searchParams={props.searchParams} />
    </Suspense>
  );
}

type TermRow = { term_id: string; number: number; starts_on: string; ends_on: string; published: boolean; has_scores: boolean };
type Line = { subject: string; ca: number | null };

async function Child({
  params,
  searchParams,
}: {
  params: Promise<{ subdomain: string; studentId: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [{ subdomain, studentId }, query] = await Promise.all([params, searchParams]);
  if (!/^[0-9a-f-]{36}$/.test(studentId)) redirect("/home");
  const school = await schoolOrNotFound(subdomain);
  const { supabase, me } = await requireMember(subdomain);
  const { data: termData, error } = await supabase.rpc("child_terms", { p_student: studentId });
  if (error) redirect("/home");
  const terms = (termData as TermRow[] | null) ?? [];
  const family = isFamilyRole(me.role);
  const { data: who } = await supabase.from("student").select("full_name, photo_path").eq("id", studentId).maybeSingle();
  const name = (who as { full_name: string } | null)?.full_name ?? "Academics";
  const hasPhoto = !!(who as { photo_path: string | null } | null)?.photo_path;
  const first = name.split(" ")[0];
  const grading = await loadGrading(supabase);

  // CA so far in the latest unpublished term that has scores (families see it if the school allows).
  const open = [...terms].reverse().find((t) => !t.published && t.has_scores);
  const { data: early } = open ? await supabase.rpc("child_result_lines", { p_student: studentId, p_term: open.term_id }) : { data: [] };
  const caLines = ((early as Line[] | null) ?? []).filter((l) => l.ca !== null);
  const published = terms.filter((t) => t.published);

  return (
    <SchoolShell
      school={school}
      me={me}
      current={family ? "home" : "results"}
      title={me.role === "student" ? "My results" : `${first}'s academics`}
      subtitle={name}
      back={{ href: "/home", label: "Back to home" }}
      actions={
        me.role === "parent" ? (
          <Link href={`/children/${studentId}/photo`} className={heroButtonClass}>
            <CameraIcon className="h-5 w-5" />
            {hasPhoto ? "Change photo" : "Add a photo"}
          </Link>
        ) : undefined
      }
    >
      {query.saved === "photo_sent" && <Toast message="Photo sent. It shows once the school has approved it." />}
      <SectionTitle>Results</SectionTitle>
      {published.length === 0 ? (
        <div className={cardClass}>
          <EmptyState title="No results yet" icon={<ChartIcon />}>
            Each term&apos;s result shows here as soon as the school publishes it{family ? ", and you'll get a notification if alerts are on" : ""}.
          </EmptyState>
        </div>
      ) : (
        <RowList>
          {published.map((t) => (
            <Row
              key={t.term_id}
              href={`/children/${studentId}/results/${t.term_id}`}
              lead={
                <IconTile tone="blue">
                  <ChartIcon />
                </IconTile>
              }
              title={`${termName(t.number)} result`}
              detail="Every subject, grades, position, comments. Download as PDF."
            />
          ))}
        </RowList>
      )}

      {open && caLines.length > 0 && (
        <>
          <SectionTitle action={<Pill tone="gold">So far</Pill>}>{`${termName(open.number)}: CA scores`}</SectionTitle>
          <ul className={`${cardClass} p-1.5`}>
            {caLines.map((l) => (
              <li key={l.subject} className="flex min-h-14 items-center justify-between gap-3 border-t border-line px-3 first:border-0">
                <span className="font-bold">{l.subject}</span>
                <span className="tabular-nums">
                  <b className="text-[18px]">{scoreText(l.ca)}</b>
                  <span className="text-caption text-ink-muted"> / {grading.ca_max}</span>
                </span>
              </li>
            ))}
          </ul>
          <p className="mt-2 px-1 text-caption text-ink-muted">Exam scores, grades and position come with the published result.</p>
        </>
      )}
    </SchoolShell>
  );
}
