import { Suspense } from "react";
import { Toast } from "@/components/app-client";
import { Bone, Loading } from "@/components/skeleton";
import { cardClass } from "@/components/ui";
import { BudgetNote, KIND_LABEL, type Budget } from "../../messages/parts";
import { SchoolShell } from "../../school-shell";
import { requireRecordsManager } from "../../students/records";
import { BudgetForm, TemplateForm } from "./wording-forms";

// The school's own message wording (FR-6.7) and monthly limit (FR-6.9).
export default function WordingPage(props: PageProps<"/s/[subdomain]/settings/messages">) {
  return (
    <Suspense
      fallback={
        <Loading label="Loading the message wording">
          <div className="app-hero h-48" />
          <div className="mx-auto -mt-16 w-full max-w-3xl px-4 sm:px-6 lg:px-10">
            <Bone className="h-72 w-full rounded-[24px]" />
          </div>
        </Loading>
      }
    >
      <Wording params={props.params} searchParams={props.searchParams} />
    </Suspense>
  );
}

const WHEN: Record<string, string> = {
  check_in: "When a student arrives on time",
  check_in_late: "When a student arrives late",
  check_out: "When a student leaves",
  check_out_early: "When a student leaves before closing time",
  absence: "Absence alert (always sent: parents can't turn it off)",
};
const SAVED: Record<string, string> = {
  wording: "Wording saved. New messages use it straight away.",
  reset: "Back to Wardwise's wording.",
  budget: "Monthly limit saved.",
};

async function Wording({
  params,
  searchParams,
}: {
  params: Promise<{ subdomain: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [{ subdomain }, query] = await Promise.all([params, searchParams]);
  const { supabase, me, school } = await requireRecordsManager(subdomain);
  const [{ data }, { data: budgetRows }] = await Promise.all([supabase.rpc("message_templates"), supabase.rpc("message_budget_status")]);
  const templates = (data as { kind: string; body: string; is_default: boolean }[] | null) ?? [];
  const budget = (budgetRows as Budget[] | null)?.[0];

  return (
    <SchoolShell
      school={school}
      me={me}
      current="wording"
      title="Message wording"
      subtitle="What Wardwise tells parents, in your school's own words."
      back={{ href: "/messages", label: "Back to messages" }}
    >
      {typeof query.saved === "string" && SAVED[query.saved] && <Toast message={SAVED[query.saved]} />}
      <div className="space-y-5">
        {templates.map((t) => (
          <section key={t.kind} aria-labelledby={`tpl-${t.kind}`} className={cardClass}>
            <h2 id={`tpl-${t.kind}`} className="text-[19px] font-bold">
              {KIND_LABEL[t.kind]}
            </h2>
            <p className="mb-3 mt-0.5 text-caption text-ink-muted">
              {WHEN[t.kind]}
              {t.is_default ? " · Wardwise's wording" : " · your wording"}
            </p>
            <TemplateForm kind={t.kind} body={t.body} isDefault={t.is_default} school={school.short_name} />
          </section>
        ))}
        <section aria-labelledby="budget-title" className={cardClass}>
          <h2 id="budget-title" className="mb-3 text-[19px] font-bold">
            Monthly limit
          </h2>
          {budget && <BudgetNote budget={budget} />}
          <BudgetForm budget={budget?.budget ?? null} />
        </section>
      </div>
    </SchoolShell>
  );
}
