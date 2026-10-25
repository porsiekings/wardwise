import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Bone, FormSkeleton, Loading } from "@/components/skeleton";
import { cardClass, textButtonClass } from "@/components/ui";
import { formatPhone } from "@/lib/login-id";
import { capitalise, statusLabel, type GuardianRecord } from "@/lib/students";
import { SchoolShell } from "../../school-shell";
import { Card, GiveLoginForm } from "../../students/[studentId]/student-controls";
import { Detail, SavedNotice, showDate } from "../../students/parts";
import { requireRecordsManager } from "../../students/records";
import { ConsentForm, GuardianForm } from "./guardian-forms";

const SAVED: Record<string, string> = {
  updated: "Details saved.",
  consent: "Consent recorded.",
};

export default function GuardianPage(props: PageProps<"/s/[subdomain]/guardians/[guardianId]">) {
  return (
    <Suspense
      fallback={
        <Loading label="Loading the parent's record">
          <div className="h-28 bg-line motion-safe:animate-pulse" />
          <div className="mx-auto mt-10 w-full max-w-2xl px-4 sm:px-6">
            <Bone className="h-7 w-56" />
            <Bone className="mt-6 h-40 w-full rounded-[12px]" />
            <FormSkeleton fields={2} />
          </div>
        </Loading>
      }
    >
      <Guardian params={props.params} searchParams={props.searchParams} />
    </Suspense>
  );
}

async function Guardian({
  params,
  searchParams,
}: {
  params: Promise<{ subdomain: string; guardianId: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [{ subdomain, guardianId }, query] = await Promise.all([params, searchParams]);
  const { supabase, me, school } = await requireRecordsManager(subdomain);
  if (!/^[0-9a-f-]{36}$/.test(guardianId)) notFound();

  // guardian_view() checks the school and writes "viewed" to the audit log (CLAUDE.md rule 4).
  const { data, error } = await supabase.rpc("guardian_view", { p_guardian_id: guardianId });
  if (error?.code === "P0002" || (!error && !data)) notFound();
  if (error) throw new Error("The parent's record could not be loaded.");
  const g = data as GuardianRecord;
  const back = g.children[0];

  return (
    <SchoolShell school={school} me={me} current="students">
      <Link
        href={back ? `/students/${back.id}` : "/students"}
        className={`${textButtonClass} -ml-2 self-start font-normal`}
      >
        {back ? `Back to ${back.full_name}` : "Back to students"}
      </Link>
      <h1 className="text-title font-bold [overflow-wrap:anywhere]">{g.full_name}</h1>
      <p className="text-body text-ink-muted">Parent or guardian</p>
      <SavedNotice messages={SAVED} saved={query.saved} />

      <section className={`${cardClass} mt-6`}>
        <dl className="grid gap-3 sm:grid-cols-2">
          <Detail label="Phone">
            <a href={`tel:${g.phone}`} className="underline underline-offset-4">
              {formatPhone(g.phone)}
            </a>
          </Detail>
          <Detail label="Email">{g.email ?? "Not given"}</Detail>
          <Detail label="Address">{g.address ?? "Not given"}</Detail>
          <Detail label="Consent">
            {g.consent_on ? `${g.consent_method}, ${showDate(g.consent_on)}` : "Not recorded yet"}
          </Detail>
        </dl>
        <details className="mt-2">
          <summary className="inline-flex min-h-12 cursor-pointer items-center font-bold underline underline-offset-4">
            Edit details
          </summary>
          <GuardianForm
            guardianId={g.id}
            initial={{ full_name: g.full_name, phone: formatPhone(g.phone), email: g.email ?? "", address: g.address ?? "" }}
          />
        </details>
      </section>

      <Card title="Children at the school">
        <ul className="mt-3 divide-y divide-line">
          {g.children.map((c) => (
            <li key={c.id} className="py-3">
              <Link href={`/students/${c.id}`} className="text-body font-bold underline underline-offset-4">
                {c.full_name}
              </Link>
              <p className="text-body text-ink-muted">
                {c.class_label ?? "No class"} · {capitalise(c.relationship)}
                {c.is_primary ? " · main contact" : ""}
                {c.status !== "active" ? ` · ${statusLabel[c.status]}` : ""}
              </p>
            </li>
          ))}
        </ul>
        {g.children.length === 0 && <p className="mt-2 text-body text-ink-muted">Not linked to any student now.</p>}
      </Card>

      <Card title="Consent (NDPA)">
        <p className="mt-1 text-body text-ink-muted">
          Record when and how this parent agreed to the school keeping their details and sending them messages.
          Wardwise sends messages only to parents with consent recorded.
        </p>
        <ConsentForm guardianId={g.id} initial={{ on: g.consent_on ?? "", method: g.consent_method ?? "" }} />
      </Card>

      <Card title="Parent login">
        {g.login ? (
          <p className="mt-2 text-body">
            {g.full_name} has a login{g.login.status === "disabled" ? ", switched off" : ""}.{" "}
            <Link href={`/people/${g.login.user_id}`} className="font-bold underline underline-offset-4">
              Manage it
            </Link>
          </p>
        ) : (
          <>
            <p className="mt-1 text-body text-ink-muted">
              Optional. For now a parent sees only their children&apos;s names and classes; arrival times, results and
              fees come later.
            </p>
            <GiveLoginForm role="parent" recordId={g.id} name={g.full_name} phone={formatPhone(g.phone)} />
          </>
        )}
      </Card>
    </SchoolShell>
  );
}
