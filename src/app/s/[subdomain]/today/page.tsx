import Link from "next/link";
import { Suspense } from "react";
import { EmptyState, MiniStat, Pill, Row, RowList, todayInLagos } from "@/components/app";
import { ActionButton } from "@/components/action-button";
import { Sheet, Tabs, Toast } from "@/components/app-client";
import { ClockIcon, GateIcon, StudentsIcon } from "@/components/icons";
import { Bone, Loading } from "@/components/skeleton";
import { cardClass, chipButtonClass, primaryButtonClass, secondaryButtonClass } from "@/components/ui";
import { timeOf } from "@/lib/gate";
import { heroButtonClass, SchoolShell } from "../school-shell";
import { Avatar } from "../students/parts";
import { sendAbsenceAlerts } from "../messages/actions";
import { requireRecordsManager } from "../students/records";
import { CorrectEntryForm } from "./gate-forms";

// Today at the gate (Stage 6, PRD flow 7.3): who is in, who has gone home, who is late or not
// in yet, and every entry with who recorded it. A wrong entry can be cancelled with a reason.
export default function TodayPage(props: PageProps<"/s/[subdomain]/today">) {
  return (
    <Suspense
      fallback={
        <Loading label="Loading today at the gate">
          <div className="app-hero h-48" />
          <div className="mx-auto -mt-16 w-full max-w-5xl px-4 sm:px-6 lg:px-10">
            <Bone className="h-28 w-full rounded-[24px]" />
            <Bone className="mt-5 h-96 w-full rounded-[24px]" />
          </div>
        </Loading>
      }
    >
      <Today params={props.params} searchParams={props.searchParams} />
    </Suspense>
  );
}

type Student = {
  student_id: string;
  full_name: string;
  class_label: string | null;
  state: "none" | "in" | "out";
  first_in: string | null;
  last_out: string | null;
  is_late: boolean;
  manual: number;
};
type Entry = {
  event_id: string;
  at: string;
  kind: "in" | "out";
  method: "camera" | "scanner" | "manual";
  gate: string;
  student_id: string;
  full_name: string;
  class_label: string | null;
  officer_name: string | null;
  manual_reason: string | null;
  manual_note: string | null;
  is_late: boolean;
  left_early: boolean;
  reentry: boolean;
  corrected_reason: string | null;
  corrected_by: string | null;
};

const REASON: Record<string, string> = { forgot_card: "Forgot card", damaged_card: "Damaged card", other: "Other" };
const METHOD: Record<string, string> = { camera: "Camera", scanner: "Scanner", manual: "By hand" };

async function Today({
  params,
  searchParams,
}: {
  params: Promise<{ subdomain: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [{ subdomain }, query] = await Promise.all([params, searchParams]);
  const { supabase, me, school } = await requireRecordsManager(subdomain);
  const [{ data: list }, { data: log }, { data: status }, { data: due }] = await Promise.all([
    supabase.rpc("gate_today"),
    supabase.rpc("gate_today_entries"),
    supabase.rpc("gate_status"),
    supabase.rpc("absence_alerts_due"),
  ]);
  const alertsDue = Number(due) || 0;
  const alerted = typeof query.count === "string" ? Number(query.count) : 0;
  const students = (list as Student[] | null) ?? [];
  const entries = (log as Entry[] | null) ?? [];
  const ready = !!(status as { ready: boolean }[] | null)?.[0]?.ready;

  const notIn = students.filter((s) => s.state === "none");
  const inSchool = students.filter((s) => s.state === "in");
  const gone = students.filter((s) => s.state === "out");
  const late = students.filter((s) => s.is_late).length;
  const manual = entries.filter((e) => e.method === "manual" && !e.corrected_reason).length;

  const studentRows = (rows: Student[], empty: string) =>
    rows.length === 0 ? (
      <div className={cardClass}>
        <EmptyState title={empty} icon={<StudentsIcon />} />
      </div>
    ) : (
      <RowList>
        {rows.map((s, i) => (
          <Row
            key={s.student_id}
            href={`/students/${s.student_id}`}
            lead={<Avatar name={s.full_name} tone={i} />}
            title={s.full_name}
            detail={[
              s.class_label,
              s.first_in ? `In ${timeOf(s.first_in)}` : null,
              s.last_out ? `Out ${timeOf(s.last_out)}` : null,
            ]
              .filter(Boolean)
              .join(" · ")}
            trail={
              <span className="flex shrink-0 flex-wrap justify-end gap-1.5">
                {s.is_late && <Pill tone="gold">Late</Pill>}
                {s.manual > 0 && <Pill tone="purple">Manual</Pill>}
              </span>
            }
          />
        ))}
      </RowList>
    );

  const entryRows =
    entries.length === 0 ? (
      <div className={cardClass}>
        <EmptyState title="No gate entries today yet" icon={<GateIcon />}>
          Scans appear here as students arrive.
        </EmptyState>
      </div>
    ) : (
      <RowList>
        {entries.map((e) => (
          <li key={e.event_id} className="flex flex-wrap items-center gap-3 rounded-[18px] px-3 py-2.5">
            <span
              className={`grid h-11 w-11 shrink-0 place-items-center rounded-[14px] text-caption font-bold ${
                e.corrected_reason ? "bg-surface-sunk text-ink" : e.kind === "in" ? "bg-success-tint text-success-ink" : "bg-blue-tint text-blue-ink"
              }`}
            >
              {e.kind === "in" ? "In" : "Out"}
            </span>
            <span className="min-w-0 flex-1">
              <span className={`block font-bold [overflow-wrap:anywhere] ${e.corrected_reason ? "line-through" : ""}`}>{e.full_name}</span>
              <span className="block text-caption text-ink-muted">
                {[timeOf(e.at), e.class_label, METHOD[e.method], e.gate, e.officer_name ? `by ${e.officer_name}` : null].filter(Boolean).join(" · ")}
              </span>
              {(e.manual_reason || e.corrected_reason || e.is_late || e.reentry) && (
                <span className="mt-1.5 flex flex-wrap gap-1.5">
                  {e.is_late && <Pill tone="gold">Late</Pill>}
                  {e.manual_reason && (
                    <Pill tone="purple">
                      {REASON[e.manual_reason]}
                      {e.manual_note ? `: ${e.manual_note}` : ""}
                    </Pill>
                  )}
                  {e.reentry && <Pill tone="blue">Back in</Pill>}
                  {e.corrected_reason && (
                    <Pill tone="red">
                      Cancelled by {e.corrected_by ?? "the office"}: {e.corrected_reason}
                    </Pill>
                  )}
                </span>
              )}
            </span>
            {!e.corrected_reason && (
              <Sheet
                label="Fix"
                title={`Fix ${e.full_name}'s entry`}
                description={`${e.kind === "in" ? "Checked in" : "Checked out"} at ${timeOf(e.at)} (${METHOD[e.method]}).`}
                triggerClass={chipButtonClass}
              >
                <CorrectEntryForm eventId={e.event_id} />
              </Sheet>
            )}
          </li>
        ))}
      </RowList>
    );

  const tab = typeof query.tab === "string" ? query.tab : undefined;

  return (
    <SchoolShell
      school={school}
      me={me}
      current="today"
      title="Today at the gate"
      subtitle={todayInLagos()}
      actions={
        <Link href="/gate" className={heroButtonClass}>
          <GateIcon className="h-5 w-5" />
          Gate screen
        </Link>
      }
    >
      {query.saved === "fixed" && <Toast message="Entry cancelled. It's kept, crossed out, with your reason." />}
      {query.saved === "absence" && (
        <Toast
          message={
            alerted === 0
              ? "No absence alerts were needed."
              : `Absence alerts sent for ${alerted} ${alerted === 1 ? "student" : "students"}.`
          }
        />
      )}
      {!ready && (
        <div className={`${cardClass} mb-5`}>
          <EmptyState
            title="Set the school times first"
            icon={<ClockIcon />}
            action={
              <Link href="/settings/times" className={primaryButtonClass}>
                Set the school times
              </Link>
            }
          >
            The gate needs to know when school starts, when students are late and when it closes.
          </EmptyState>
        </div>
      )}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <MiniStat value={inSchool.length} label="in school" tone="brand" icon={<StudentsIcon />} />
        <MiniStat value={gone.length} label="gone home" tone="blue" icon={<GateIcon />} />
        <MiniStat value={late} label="late" tone="gold" icon={<ClockIcon />} />
        <MiniStat value={notIn.length} label="not in yet" tone="red" icon={<StudentsIcon />} />
      </div>
      {ready && (
        <section aria-labelledby="absence-title" className={`${cardClass} mt-4`}>
          <h2 id="absence-title" className="font-bold">
            Absence alerts
          </h2>
          <p className="mb-3 mt-1 text-caption text-ink-muted">
            {alertsDue === 0
              ? "Nobody is waiting for an absence alert. Each parent gets at most one a day."
              : `${alertsDue} ${alertsDue === 1 ? "student has" : "students have"} not arrived and ${alertsDue === 1 ? "has" : "have"} no alert yet today. Their parents with consent get one message each.`}
          </p>
          {alertsDue > 0 && (
            <ActionButton
              action={sendAbsenceAlerts}
              label={`Send absence alerts (${alertsDue})`}
              pendingLabel="Sending…"
              className={`${secondaryButtonClass} sm:w-auto`}
            />
          )}
        </section>
      )}
      <p className="mt-3 px-1 text-caption text-ink-muted">
        {manual === 0 ? "No manual entries today." : `${manual} manual ${manual === 1 ? "entry" : "entries"} today (shown in All entries).`}
      </p>

      <p className="mt-3 flex flex-wrap items-center gap-2 px-1">
        <span className="text-caption font-bold">Download as Excel:</span>
        <a href="/today/export?list=absent" className={chipButtonClass}>Not in yet</a>
        <a href="/today/export?list=in" className={chipButtonClass}>In school</a>
        <a href="/today/export?list=out" className={chipButtonClass}>Gone home</a>
      </p>

      <div className="mt-5">
        <Tabs
          label="Today at the gate"
          initial={tab}
          tabs={[
            { key: "absent", label: `Not in (${notIn.length})`, content: studentRows(notIn, "Everyone is in") },
            { key: "in", label: `In (${inSchool.length})`, content: studentRows(inSchool, "Nobody is in school yet") },
            { key: "out", label: `Gone (${gone.length})`, content: studentRows(gone, "Nobody has gone home yet") },
            { key: "entries", label: "All entries", content: entryRows },
          ]}
        />
      </div>
    </SchoolShell>
  );
}
