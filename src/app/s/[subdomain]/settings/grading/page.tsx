import { Suspense } from "react";
import { Toast } from "@/components/app-client";
import { Bone, Loading } from "@/components/skeleton";
import { cardClass } from "@/components/ui";
import { loadGrading } from "../../results/data";
import { GradingForm } from "../../results/result-forms";
import { SchoolShell } from "../../school-shell";
import { requireRecordsManager } from "../../students/records";

// Settings → Grading (step 8): the CA and exam split, the grade bands, and two choices.
export default function GradingPage(props: PageProps<"/s/[subdomain]/settings/grading">) {
  return (
    <Suspense
      fallback={
        <Loading label="Loading grading">
          <div className="app-hero h-48" />
          <div className="mx-auto -mt-16 w-full max-w-3xl px-4 sm:px-6 lg:px-10">
            <Bone className="h-96 w-full rounded-[28px]" />
          </div>
        </Loading>
      }
    >
      <Grading params={props.params} searchParams={props.searchParams} />
    </Suspense>
  );
}

async function Grading({
  params,
  searchParams,
}: {
  params: Promise<{ subdomain: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [{ subdomain }, query] = await Promise.all([params, searchParams]);
  const { supabase, me, school } = await requireRecordsManager(subdomain);
  const g = await loadGrading(supabase);
  return (
    <SchoolShell
      school={school}
      me={me}
      current="settings"
      title="Grading"
      subtitle="How scores become grades on every result"
      back={{ href: "/settings", label: "Back to settings" }}
    >
      {query.saved && <Toast message="Grading saved. Every result uses it from now on." />}
      <section className={cardClass}>
        <GradingForm ca={g.ca_max} bands={g.bands} showPosition={g.show_position} showCaEarly={g.show_ca_early} />
      </section>
    </SchoolShell>
  );
}
