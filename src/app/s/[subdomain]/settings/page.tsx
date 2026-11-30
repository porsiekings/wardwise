import Image from "next/image";
import { Suspense } from "react";
import { IconTile, Row, RowList, SectionTitle } from "@/components/app";
import { CalendarIcon, CardIcon, ChartIcon, ChatIcon, ClassesIcon, ClockIcon, EditIcon, ShieldIcon } from "@/components/icons";
import { Bone, Loading } from "@/components/skeleton";
import { cardClass } from "@/components/ui";
import { dayText } from "@/lib/attendance";
import { DESIGNS, isDesignId } from "@/lib/card-designs";
import { photoUrl } from "@/lib/website";
import type { Budget } from "../messages/parts";
import { lagosToday } from "../reports/report-query";
import { SchoolShell } from "../school-shell";
import { Toast } from "@/components/app-client";
import { requireRecordsManager } from "../students/records";
import { SchoolNameForm } from "./name-form";
import { TwoStepCodes } from "./two-step-codes";

// Every school setting in one place (PRD 6.15), each with what it's set to now and where to
// change it. The settings themselves live on their own pages.
export default function SettingsPage(props: PageProps<"/s/[subdomain]/settings">) {
  return (
    <Suspense
      fallback={
        <Loading label="Loading the settings">
          <div className="app-hero h-48" />
          <div className="mx-auto -mt-16 w-full max-w-3xl px-4 sm:px-6 lg:px-10">
            <Bone className="h-96 w-full rounded-[24px]" />
          </div>
        </Loading>
      }
    >
      <Settings params={props.params} searchParams={props.searchParams} />
    </Suspense>
  );
}

const hm = (t: string | null | undefined) => (t ? t.slice(0, 5).replace(/^0/, "") : null);
const TERM = ["", "First term", "Second term", "Third term"];

async function Settings({
  params,
  searchParams,
}: {
  params: Promise<{ subdomain: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [{ subdomain }, query] = await Promise.all([params, searchParams]);
  const { supabase, me, school } = await requireRecordsManager(subdomain);
  const today = lagosToday();
  const { data: year } = await supabase.from("academic_year").select("id, name").eq("is_current", true).maybeSingle();
  const [{ data: times }, { data: auto }, { data: budgetRows }, { data: wording }, { data: terms }, { data: holiday }, { data: summary }] =
    await Promise.all([
      supabase.rpc("school_times"),
      supabase.rpc("absence_auto_settings"),
      supabase.rpc("message_budget_status"),
      supabase.rpc("message_templates"),
      year ? supabase.from("term").select("number, starts_on, ends_on").eq("academic_year_id", year.id).order("number") : Promise.resolve({ data: [] }),
      supabase.from("non_school_day").select("day, name").gte("day", today).order("day").limit(1),
      supabase.rpc("dashboard_summary"),
    ]);
  const { data: codesLeft } = await supabase.rpc("two_step_backup_codes_left");
  const [{ count: subjectCount }, { data: cardDesign }] = await Promise.all([
    supabase.from("subject").select("id", { count: "exact", head: true }),
    supabase.rpc("card_design"),
  ]);
  const t = (times as { start_time: string | null; late_after: string | null; close_time: string | null; close_time_friday: string | null; duplicate_seconds: number }[] | null)?.[0];
  const a = (auto as { auto: boolean; at: string }[] | null)?.[0];
  const budget = (budgetRows as Budget[] | null)?.[0];
  const own = ((wording as { is_default: boolean }[] | null) ?? []).filter((w) => !w.is_default).length;
  const termRows = (terms as { number: number; starts_on: string; ends_on: string }[] | null) ?? [];
  const term = termRows.find((x) => x.starts_on <= today && today <= x.ends_on) ?? termRows.find((x) => x.starts_on > today);
  const next = (holiday as { day: string; name: string }[] | null)?.[0];
  const classes = (summary as { classes: number }[] | null)?.[0]?.classes ?? 0;

  const day = t?.start_time
    ? `Starts ${hm(t.start_time)}, late after ${hm(t.late_after)}, closes ${hm(t.close_time)}${t.close_time_friday ? ` (Friday ${hm(t.close_time_friday)})` : ""}`
    : "Not set yet: the gate won't scan until these are set";

  return (
    <SchoolShell
      school={school}
      me={me}
      current="settings"
      title="Settings"
      subtitle={`How Wardwise works at ${school.short_name}. Tap a setting to change it.`}
    >
      {query.saved === "name" && <Toast message="School name saved. It shows everywhere straight away." />}
      <SectionTitle onHero>The school day</SectionTitle>
      <RowList>
        <Row
          href="/settings/times"
          lead={<IconTile tone="brand"><ClockIcon /></IconTile>}
          title="School times"
          detail={`${day}${t ? ` · repeat scans ignored for ${t.duplicate_seconds} seconds` : ""}`}
        />
        <Row
          href="/settings/calendar"
          lead={<IconTile tone="blue"><CalendarIcon /></IconTile>}
          title="Terms and holidays"
          detail={[
            term ? `${TERM[term.number] ?? `Term ${term.number}`}: ${dayText(term.starts_on)} to ${dayText(term.ends_on)}` : "No terms set yet",
            next ? `next day off: ${next.name}, ${dayText(next.day)}` : "no holidays added",
          ].join(" · ")}
        />
        <Row
          href="/classes"
          lead={<IconTile tone="purple"><ClassesIcon /></IconTile>}
          title="School year and classes"
          detail={year ? `${year.name} · ${classes} ${classes === 1 ? "class" : "classes"}` : "Not set up yet"}
        />
        <Row
          href="/settings/grading"
          lead={<IconTile tone="blue"><ChartIcon /></IconTile>}
          title="Grading"
          detail="CA and exam split, grades A1 to F9, positions"
        />
        <Row
          href="/settings/subjects"
          lead={<IconTile tone="gold"><ClassesIcon /></IconTile>}
          title="Subjects"
          detail={subjectCount ? `${subjectCount} ${subjectCount === 1 ? "subject" : "subjects"} · give teachers theirs under People` : "None yet: start with the usual subjects"}
        />
      </RowList>

      <SectionTitle>Parent messages</SectionTitle>
      <RowList>
        <Row
          href="/settings/messages"
          lead={<IconTile tone="gold"><ChatIcon /></IconTile>}
          title="Message wording"
          detail={own === 0 ? "Wardwise's wording for every message" : `Your own wording for ${own} of 5 messages`}
        />
        <Row
          href="/settings/messages"
          lead={<IconTile tone="red"><ShieldIcon /></IconTile>}
          title="Monthly message limit"
          detail={
            budget?.budget
              ? `${budget.used.toLocaleString("en-NG")} of ${budget.budget.toLocaleString("en-NG")} used this month`
              : `No limit set · ${budget?.used ?? 0} used this month`
          }
        />
        <Row
          href="/settings/times"
          lead={<IconTile tone="gold"><ClockIcon /></IconTile>}
          title="Automatic absence alerts"
          detail={a?.auto ? `On, at ${hm(a.at)} on school days` : "Off: send them from Today at the gate"}
        />
      </RowList>
      <p className="mt-2 px-1 text-caption text-ink-muted">Practice mode: no message reaches a real phone until the owner approves real sending in writing.</p>

      <SectionTitle>Branding</SectionTitle>
      <section className={cardClass} aria-label="Branding">
        <div className="flex items-center gap-4">
          <span className="grid h-16 w-16 shrink-0 place-items-center overflow-hidden rounded-[18px] bg-white shadow-panel">
            {school.logo_path ? (
              <Image src={photoUrl(school.logo_path)} alt="" width={64} height={64} className="h-full w-full object-contain" />
            ) : (
              <span aria-hidden className="h-8 w-8 rounded-[10px] bg-brand" />
            )}
          </span>
          <span className="min-w-0">
            <b className="block [overflow-wrap:anywhere]">{school.name}</b>
            <span className="block text-caption text-ink-muted">
              Short name &ldquo;{school.short_name}&rdquo; · colour{" "}
              <span aria-hidden className="inline-block h-3 w-3 rounded-full align-middle" style={{ background: school.brand_color }} /> {school.brand_color}
            </span>
          </span>
        </div>
        <p className="mt-3 text-body">
          Used on the website, on ID cards, and to start every parent message (&ldquo;{school.short_name}: …&rdquo;).
        </p>
        <p className="mt-1 text-caption text-ink-muted">
          {me.role === "proprietor"
            ? "You can change the name and the logo. The colour is set by Wardwise: ask us to change it."
            : "The proprietor can change the name, and admins the logo. The colour is set by Wardwise."}
        </p>
        {me.role === "proprietor" && (
          <div className="mt-4 border-t border-line pt-4">
            <SchoolNameForm name={school.name} shortName={school.short_name} />
          </div>
        )}
        <RowList className="mt-3 shadow-none ring-1 ring-line">
          <Row href="/website/details" lead={<IconTile tone="purple"><EditIcon /></IconTile>} title="Change the logo" detail="On the website editor" />
          <Row
            href="/settings/cards"
            lead={<IconTile tone="gold"><CardIcon /></IconTile>}
            title="ID card design"
            detail={`${DESIGNS[isDesignId(cardDesign) ? cardDesign : "classic"].name} · four designs to choose from`}
          />
        </RowList>
      </section>
      <SectionTitle>Your sign-in</SectionTitle>
      <section className={cardClass} aria-label="Your two-step sign-in">
        <TwoStepCodes left={typeof codesLeft === "number" ? codesLeft : 0} />
      </section>
    </SchoolShell>
  );
}
