import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Bone, FormSkeleton, Loading } from "@/components/skeleton";
import { EmptyState, IconTile, Pill, Row, RowList, SectionTitle, toneClass } from "@/components/app";
import { Sheet, Toast } from "@/components/app-client";
import { EditIcon, HomeIcon, PeopleIcon, ShieldIcon, StudentsIcon } from "@/components/icons";
import { cardClass, primaryButtonClass, secondaryButtonClass } from "@/components/ui";
import { formatPhone } from "@/lib/login-id";
import { capitalise, initials, statusLabel, type GuardianRecord } from "@/lib/students";
import { SchoolShell } from "../../school-shell";
import { GiveLoginForm } from "../../students/[studentId]/student-controls";
import { showDate } from "../../students/parts";
import { requireRecordsManager } from "../../students/records";
import { GuardianChoicesForm } from "../../messages/message-forms";
import { MessageList } from "../../messages/message-list";
import type { MessageRow } from "../../messages/parts";
import { ConsentForm, GuardianForm } from "./guardian-forms";

const SAVED_MESSAGES: Record<string, string> = {
  updated: "Details saved.",
  consent: "Consent recorded.",
  choices: "Message choices saved.",
};

export default function GuardianPage(props: PageProps<"/s/[subdomain]/guardians/[guardianId]">) {
  return (
    <Suspense
      fallback={
        <Loading label="Loading the parent's record">
          <div className="app-hero h-48" />
          <div className="mx-auto -mt-16 w-full max-w-3xl px-4 sm:px-6 lg:px-10">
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
  const { data: sent } = await supabase
    .from("message")
    .select("id, created_at, kind, channel, to_phone, body, status, not_sent_reason, attempts, error, fallback_of")
    .eq("guardian_id", g.id)
    .order("created_at", { ascending: false })
    .limit(10);
  const saved = typeof query.saved === "string" ? SAVED_MESSAGES[query.saved] : undefined;
  const back = g.children[0];

  return (
    <SchoolShell
      school={school}
      me={me}
      current="students"
      title={g.full_name}
      subtitle="Parent or guardian"
      back={{ href: back ? `/students/${back.id}` : "/students", label: back ? `Back to ${back.full_name}` : "Back to students" }}
    >
      {saved && <Toast message={saved} />}
      <section className={`${cardClass} p-2`}>
        <ul>
          <Row
            href={`tel:${g.phone}`}
            lead={<IconTile tone="brand"><PhoneIcon /></IconTile>}
            title={formatPhone(g.phone)}
            detail="Phone · tap to call"
            chevron={false}
          />
          <Row lead={<IconTile tone="blue"><MailIcon /></IconTile>} title={g.email ?? "Not given"} detail="Email" />
          <Row lead={<IconTile tone="purple"><HomeIcon /></IconTile>} title={g.address ?? "Not given"} detail="Address" />
          <Row
            lead={<IconTile tone={g.consent_on ? "brand" : "gold"}><ShieldIcon /></IconTile>}
            title={g.consent_on ? `${g.consent_method}, ${showDate(g.consent_on)}` : "Not recorded yet"}
            detail="Consent (NDPA)"
            trail={g.consent_on ? <Pill tone="brand">Recorded</Pill> : <Pill tone="gold">Needed</Pill>}
          />
        </ul>
        <div className="grid gap-2.5 p-2 sm:grid-cols-2">
          <Sheet label="Edit details" title="Edit details" triggerClass={secondaryButtonClass} icon={<EditIcon className="h-5 w-5" />}>
            <GuardianForm
              guardianId={g.id}
              initial={{ full_name: g.full_name, phone: formatPhone(g.phone), email: g.email ?? "", address: g.address ?? "" }}
            />
          </Sheet>
          <Sheet
            label={g.consent_on ? "Update consent" : "Record consent"}
            title="Consent (NDPA)"
            description="When and how this parent agreed to the school keeping their details and messaging them. Wardwise messages only parents with consent recorded."
            triggerClass={g.consent_on ? secondaryButtonClass : primaryButtonClass}
            icon={<ShieldIcon className="h-5 w-5" />}
          >
            <ConsentForm guardianId={g.id} initial={{ on: g.consent_on ?? "", method: g.consent_method ?? "" }} />
          </Sheet>
        </div>
      </section>

      <SectionTitle>Children at the school</SectionTitle>
      {g.children.length === 0 ? (
        <div className={cardClass}>
          <EmptyState title="No children linked" icon={<StudentsIcon />}>
            Not linked to any student now.
          </EmptyState>
        </div>
      ) : (
        <RowList>
          {g.children.map((c, i) => (
            <Row
              key={c.id}
              href={`/students/${c.id}`}
              lead={<span className={`grid h-11 w-11 place-items-center rounded-[14px] font-display text-[14px] ${toneClass((["brand", "gold", "blue", "red"] as const)[i % 4])}`} aria-hidden>{initials(c.full_name)}</span>}
              title={c.full_name}
              detail={`${c.class_label ?? "No class"} · ${capitalise(c.relationship)}${c.is_primary ? " · main contact" : ""}${c.status !== "active" ? ` · ${statusLabel[c.status]}` : ""}`}
            />
          ))}
        </RowList>
      )}

      <SectionTitle>Messages</SectionTitle>
      <section aria-label="Message choices" className={`${cardClass} mb-3`}>
        {!g.consent_on && (
          <p className="mb-3 rounded-[14px] bg-warning-tint px-4 py-3 font-bold text-warning-ink">
            No messages go to this parent until their consent is recorded.
          </p>
        )}
        <GuardianChoicesForm guardianId={g.id} arrivals={g.notify_arrivals} departures={g.notify_departures} />
      </section>
      <MessageList
        rows={((sent as Omit<MessageRow, "student_name" | "guardian_name">[] | null) ?? []).map((m) => ({ ...m, student_name: null, guardian_name: null }))}
        empty="No messages to this parent yet."
      />

      <SectionTitle>Parent login</SectionTitle>
      {g.login ? (
        <RowList>
          <Row
            href={`/people/${g.login.user_id}`}
            lead={<IconTile tone="blue"><PeopleIcon /></IconTile>}
            title={g.login.status === "disabled" ? "Login switched off" : "Has a login"}
            detail="Manage it"
          />
        </RowList>
      ) : (
        <div className={cardClass}>
          <p className="text-caption text-ink-muted">Optional. For now a parent sees only their children&apos;s names and classes.</p>
          <GiveLoginForm role="parent" recordId={g.id} name={g.full_name} phone={formatPhone(g.phone)} />
        </div>
      )}
    </SchoolShell>
  );
}

function PhoneIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth={2.2} aria-hidden>
      <path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2z" />
    </svg>
  );
}

function MailIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth={2.2} aria-hidden>
      <rect x="3" y="5" width="18" height="14" rx="3" />
      <path d="M4 7l8 6 8-6" />
    </svg>
  );
}
