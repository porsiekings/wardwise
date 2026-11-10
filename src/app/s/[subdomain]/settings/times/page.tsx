import { Suspense } from "react";
import { Toast } from "@/components/app-client";
import { Bone, Loading } from "@/components/skeleton";
import { cardClass } from "@/components/ui";
import Link from "next/link";
import { heroButtonClass, SchoolShell } from "../../school-shell";
import { requireRecordsManager } from "../../students/records";
import { AbsenceAutoForm } from "../../reports/calendar-forms";
import { SchoolTimesForm } from "../../today/gate-forms";

// The school day's times (Stage 6). The gate won't run until they're set (DECISIONS, 23 October).
export default function SchoolTimesPage(props: PageProps<"/s/[subdomain]/settings/times">) {
  return (
    <Suspense
      fallback={
        <Loading label="Loading the school times">
          <div className="app-hero h-48" />
          <div className="mx-auto -mt-16 w-full max-w-3xl px-4 sm:px-6 lg:px-10">
            <Bone className="h-72 w-full rounded-[24px]" />
          </div>
        </Loading>
      }
    >
      <Times params={props.params} searchParams={props.searchParams} />
    </Suspense>
  );
}

type Times = {
  start_time: string | null;
  late_after: string | null;
  close_time: string | null;
  close_time_friday: string | null;
  duplicate_seconds: number;
};

async function Times({
  params,
  searchParams,
}: {
  params: Promise<{ subdomain: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [{ subdomain }, query] = await Promise.all([params, searchParams]);
  const { supabase, me, school } = await requireRecordsManager(subdomain);
  const [{ data }, { data: autoRows }] = await Promise.all([supabase.rpc("school_times"), supabase.rpc("absence_auto_settings")]);
  const auto = (autoRows as { auto: boolean; at: string }[] | null)?.[0];
  const t = (data as Times[] | null)?.[0];
  const unset = !t?.start_time || !t.late_after || !t.close_time;

  return (
    <SchoolShell
      school={school}
      me={me}
      current="times"
      title="School times"
      actions={
        <>
          <Link href="/settings/calendar" className={heroButtonClass}>
            Calendar
          </Link>
          <Link href="/settings/messages" className={heroButtonClass}>
            Message wording
          </Link>
        </>
      }
      subtitle="The gate uses these to mark students late and to spot early leavers."
    >
      {query.saved === "times" && <Toast message="School times saved. The gate uses them straight away." />}
      {query.saved === "auto" && <Toast message="Absence alert settings saved." />}
      {unset && (
        <p role="status" className="mb-5 rounded-[20px] bg-warning-tint px-5 py-4 font-bold text-warning-ink shadow-panel">
          The gate won&apos;t scan until these times are set.
        </p>
      )}
      <section className={cardClass}>
        <SchoolTimesForm
          start={t?.start_time ?? null}
          late={t?.late_after ?? null}
          close={t?.close_time ?? null}
          closeFriday={t?.close_time_friday ?? null}
          wait={t?.duplicate_seconds ?? 30}
        />
      </section>
      <section aria-labelledby="auto-title" className={`${cardClass} mt-5`}>
        <h2 id="auto-title" className="mb-3 text-[19px] font-bold">
          Absence alerts
        </h2>
        <AbsenceAutoForm auto={!!auto?.auto} at={auto?.at ?? "09:00:00"} />
      </section>
    </SchoolShell>
  );
}
