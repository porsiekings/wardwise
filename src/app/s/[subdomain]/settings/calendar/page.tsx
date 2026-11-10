import { Suspense } from "react";
import { ActionButton } from "@/components/action-button";
import { EmptyState, IconTile, Row, RowList, SectionTitle } from "@/components/app";
import { Toast } from "@/components/app-client";
import { CalendarIcon } from "@/components/icons";
import { Bone, Loading } from "@/components/skeleton";
import { cardClass, chipButtonClass } from "@/components/ui";
import { dayText } from "@/lib/attendance";
import { removeNonSchoolDay } from "../../reports/actions";
import { NonSchoolDayForm } from "../../reports/calendar-forms";
import { SchoolShell } from "../../school-shell";
import { requireRecordsManager } from "../../students/records";

// The school calendar (FR-15.2): the terms, and holidays and other days without school. On those
// days nobody is marked absent and no absence alert goes out.
export default function CalendarPage(props: PageProps<"/s/[subdomain]/settings/calendar">) {
  return (
    <Suspense
      fallback={
        <Loading label="Loading the school calendar">
          <div className="app-hero h-48" />
          <div className="mx-auto -mt-16 w-full max-w-3xl px-4 sm:px-6 lg:px-10">
            <Bone className="h-72 w-full rounded-[24px]" />
          </div>
        </Loading>
      }
    >
      <Calendar params={props.params} searchParams={props.searchParams} />
    </Suspense>
  );
}

const TERM = ["", "First term", "Second term", "Third term"];
const SAVED: Record<string, string> = { added: "Day saved. Nobody is marked absent on it.", removed: "Day removed. It's a school day again." };

async function Calendar({
  params,
  searchParams,
}: {
  params: Promise<{ subdomain: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [{ subdomain }, query] = await Promise.all([params, searchParams]);
  const { supabase, me, school } = await requireRecordsManager(subdomain);
  const { data: year } = await supabase.from("academic_year").select("id, name, starts_on, ends_on").eq("is_current", true).maybeSingle();
  const [{ data: terms }, { data: days }] = await Promise.all([
    year ? supabase.from("term").select("number, starts_on, ends_on").eq("academic_year_id", year.id).order("number") : Promise.resolve({ data: [] }),
    supabase
      .from("non_school_day")
      .select("day, name")
      .gte("day", year?.starts_on ?? "1900-01-01")
      .order("day"),
  ]);
  const termRows = (terms as { number: number; starts_on: string; ends_on: string }[] | null) ?? [];
  const dayRows = (days as { day: string; name: string }[] | null) ?? [];

  return (
    <SchoolShell
      school={school}
      me={me}
      current="calendar"
      title="School calendar"
      subtitle="School days are weekdays in a term. Add holidays and other days without school."
      back={{ href: "/settings/times", label: "Back to school times" }}
    >
      {typeof query.saved === "string" && SAVED[query.saved] && <Toast message={SAVED[query.saved]} />}

      <SectionTitle>{year ? `Terms, ${year.name}` : "Terms"}</SectionTitle>
      {termRows.length === 0 ? (
        <p className={`${cardClass} text-body text-ink-muted`}>
          No terms set yet, so every weekday counts as a school day. Set the terms on the Classes page.
        </p>
      ) : (
        <RowList>
          {termRows.map((t) => (
            <Row
              key={t.number}
              lead={
                <IconTile tone="blue">
                  <CalendarIcon />
                </IconTile>
              }
              title={TERM[t.number] ?? `Term ${t.number}`}
              detail={`${dayText(t.starts_on)} to ${dayText(t.ends_on)}`}
            />
          ))}
        </RowList>
      )}

      <SectionTitle>Add a day without school</SectionTitle>
      <section className={cardClass}>
        <NonSchoolDayForm />
      </section>

      <SectionTitle>Holidays and days without school</SectionTitle>
      {dayRows.length === 0 ? (
        <div className={cardClass}>
          <EmptyState title="None added yet" icon={<CalendarIcon />}>
            Weekends never count. Add public holidays and mid-term breaks here.
          </EmptyState>
        </div>
      ) : (
        <RowList>
          {dayRows.map((d) => (
            <Row
              key={d.day}
              lead={
                <IconTile tone="gold">
                  <CalendarIcon />
                </IconTile>
              }
              title={d.name}
              detail={dayText(d.day)}
              trail={
                <ActionButton
                  action={removeNonSchoolDay.bind(null, d.day)}
                  label="Remove"
                  pendingLabel="Removing…"
                  className={chipButtonClass}
                />
              }
            />
          ))}
        </RowList>
      )}
    </SchoolShell>
  );
}
