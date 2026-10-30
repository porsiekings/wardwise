import { redirect } from "next/navigation";
import { Suspense } from "react";
import { Bone, Loading } from "@/components/skeleton";
import { cardClass } from "@/components/ui";
import { EmptyState, IconTile, Row, RowList, SectionTitle } from "@/components/app";
import { LogIcon } from "@/components/icons";
import { describe, ENTRY_COLUMNS, kindOf, type Entry } from "./describe";
import { KIND } from "./kinds";
const dayName = new Intl.DateTimeFormat("en-NG", { timeZone: "Africa/Lagos", weekday: "long", day: "numeric", month: "long", year: "numeric" });
const timeOnly = new Intl.DateTimeFormat("en-NG", { timeZone: "Africa/Lagos", hour: "numeric", minute: "2-digit" });

/** Entries grouped by day (Lagos time), newest first: [["Wednesday 28 October 2026", [...]], ...]. */
function days(entries: Entry[]) {
  const groups = new Map<string, Entry[]>();
  for (const e of entries) {
    const d = dayName.format(new Date(e.at));
    groups.set(d, [...(groups.get(d) ?? []), e]);
  }
  return [...groups.entries()];
}
import { requireMember, schoolOrNotFound } from "../member";
import { SchoolShell } from "../school-shell";

export default function AuditPage(props: PageProps<"/s/[subdomain]/audit">) {
  return (
    <Suspense
      fallback={
        <Loading label="Loading the audit log">
          <div className="app-hero h-48" />
          <div className="mx-auto -mt-16 w-full max-w-3xl px-4 sm:px-6 lg:px-10">
            <Bone className="h-96 w-full rounded-[24px]" />
          </div>
        </Loading>
      }
    >
      <Audit params={props.params} />
    </Suspense>
  );
}

async function Audit({ params }: { params: Promise<{ subdomain: string }> }) {
  const { subdomain } = await params;
  const school = await schoolOrNotFound(subdomain);
  const { supabase, me } = await requireMember(subdomain);
  if (me.role !== "proprietor" && me.role !== "school_admin") redirect("/home");

  // The access rules only return this school's entries, and only to its proprietor and admins.
  const { data, error } = await supabase
    .from("audit_log")
    .select(ENTRY_COLUMNS)
    .order("at", { ascending: false })
    .order("id", { ascending: false })
    .limit(200);
  const entries = (data as Entry[] | null) ?? [];

  return (
    <SchoolShell
      school={school}
      me={me}
      current="audit"
      title="Audit log"
      subtitle="Who did what, newest first. Nobody can change or delete these entries."
    >
      {error ? (
        <p role="alert" className={`${cardClass} font-bold text-danger-ink`}>
          The audit log could not be loaded. Check your internet connection and refresh the page.
        </p>
      ) : entries.length === 0 ? (
        <div className={cardClass}>
          <EmptyState title="Nothing recorded yet" icon={<LogIcon />} />
        </div>
      ) : (
        days(entries).map(([day, list], i) => (
          <section key={day}>
            {i === 0 ? <h2 className="sr-only">{day}</h2> : <SectionTitle>{day}</SectionTitle>}
            <RowList>
              {i === 0 && <li className="px-3 pb-1 pt-2 text-caption font-bold text-ink-muted" aria-hidden>{day}</li>}
              {list.map((e) => {
                const k = KIND[kindOf(e.action)];
                return (
                  <Row
                    key={e.id}
                    lead={
                      <IconTile tone={k.tone}>
                        <k.Icon />
                      </IconTile>
                    }
                    title={describe(e)}
                    detail={`${timeOnly.format(new Date(e.at))}${e.by_platform_owner ? " · by the Wardwise platform owner" : ""}`}
                  />
                );
              })}
            </RowList>
          </section>
        ))
      )}
    </SchoolShell>
  );
}
