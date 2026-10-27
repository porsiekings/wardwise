import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Bone, FormSkeleton, Loading } from "@/components/skeleton";
import { cardClass, primaryButtonClass, textButtonClass } from "@/components/ui";
import { formatPhone } from "@/lib/login-id";
import { capitalise, statusLabel, type StudentRecord } from "@/lib/students";
import { signStudentPhotos } from "@/lib/supabase/admin";
import { SchoolShell } from "../../school-shell";
import { Avatar, Detail, SavedNotice, showDate } from "../parts";
import { requireRecordsManager } from "../records";
import { ActionButton } from "@/components/action-button";
import { PrintOne, ReissueForm } from "../../cards/card-controls";
import { issueCard } from "../actions";
import { Card, GiveLoginForm, GuardianActions, LinkGuardianForm, PhotoControls, StatusForm } from "./student-controls";

type CardRow = {
  id: string;
  status: "active" | "blocked";
  issued_at: string;
  printed_at: string | null;
  blocked_at: string | null;
  blocked_reason: string | null;
};
const dayOf = (ts: string) => showDate(ts.slice(0, 10));

const SAVED: Record<string, string> = {
  added: "Student added. Now add their parent or guardian.",
  updated: "Details saved.",
  status: "Status saved.",
  photo: "Photo saved.",
  photo_removed: "Photo removed.",
  parent: "Parent added.",
  unlinked: "Parent removed from this student. Their record is kept.",
  main: "Main contact changed.",
  card: "Card made. It's ready to print.",
  reissued: "The old card is blocked and no longer works. The new card is ready to print.",
};

export default function StudentPage(props: PageProps<"/s/[subdomain]/students/[studentId]">) {
  return (
    <Suspense
      fallback={
        <Loading label="Loading the student's record">
          <div className="h-28 bg-line motion-safe:animate-pulse" />
          <div className="mx-auto mt-10 w-full max-w-2xl px-4 sm:px-6">
            <div className="flex items-center gap-4">
              <Bone className="h-24 w-24 rounded-full" />
              <Bone className="h-7 w-48" />
            </div>
            <Bone className="mt-6 h-40 w-full rounded-[12px]" />
            <FormSkeleton fields={3} />
          </div>
        </Loading>
      }
    >
      <Student params={props.params} searchParams={props.searchParams} />
    </Suspense>
  );
}

async function Student({
  params,
  searchParams,
}: {
  params: Promise<{ subdomain: string; studentId: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [{ subdomain, studentId }, query] = await Promise.all([params, searchParams]);
  const { supabase, me, school } = await requireRecordsManager(subdomain);
  if (!/^[0-9a-f-]{36}$/.test(studentId)) notFound();

  // student_view() checks the school and writes "viewed" to the audit log (CLAUDE.md rule 4).
  const { data, error } = await supabase.rpc("student_view", { p_student_id: studentId });
  if (error?.code === "P0002" || (!error && !data)) notFound();
  if (error) throw new Error("The student's record could not be loaded.");
  const s = data as StudentRecord;
  const [photos, { data: cardRows }] = await Promise.all([
    signStudentPhotos(s.photo_path ? [s.photo_path] : []),
    supabase.rpc("card_history", { p_student_id: s.id }),
  ]);
  const photo = s.photo_path ? photos[s.photo_path] : null;
  const cards = (cardRows as CardRow[] | null) ?? [];
  const activeCard = cards.find((c) => c.status === "active");
  const blocked = cards.filter((c) => c.status === "blocked");

  return (
    <SchoolShell school={school} me={me} current="students">
      <Link href="/students" className={`${textButtonClass} -ml-2 self-start font-normal`}>
        Back to students
      </Link>
      <div className="mt-2 flex items-center gap-4">
        <Avatar name={s.full_name} url={photo} size="lg" />
        <div className="min-w-0">
          <h1 className="text-title font-bold [overflow-wrap:anywhere]">{s.full_name}</h1>
          <p className="text-body text-ink-muted">
            {s.class_label ?? "No class"} · {statusLabel[s.status]}
          </p>
        </div>
      </div>
      <SavedNotice messages={SAVED} saved={query.saved} />

      <section className={`${cardClass} mt-6`}>
        <dl className="grid gap-3 sm:grid-cols-2">
          <Detail label="Admission number">{s.admission_no}</Detail>
          <Detail label="Class">{s.class_label ?? "No class"}</Detail>
          <Detail label="Gender">{s.gender ? capitalise(s.gender) : "Not given"}</Detail>
          <Detail label="Date of birth">{showDate(s.date_of_birth)}</Detail>
          <Detail label="Admission date">{showDate(s.admission_date)}</Detail>
          <Detail label="Status">{statusLabel[s.status]}</Detail>
        </dl>
        <Link href={`/students/${s.id}/edit`} className={`${textButtonClass} -ml-2 mt-2`}>
          Edit details
        </Link>
      </section>

      <Card title="Photo">
        <p className="mt-1 text-body text-ink-muted">
          Optional. Kept private, and shown only to staff allowed to see this student. It will go on the ID card.
        </p>
        <div className="mt-3">
          <PhotoControls studentId={s.id} hasPhoto={!!s.photo_path} />
        </div>
      </Card>

      <Card title="Parents and guardians">
        {s.guardians.length === 0 ? (
          <p className="mt-2 rounded-[6px] bg-warning-tint px-4 py-3 text-body text-warning-ink">
            No parent or guardian yet. Every student needs at least one, with a phone number.
          </p>
        ) : (
          <ul className="mt-3 divide-y divide-line">
            {s.guardians.map((g) => (
              <li key={g.id} className="py-3">
                <Link href={`/guardians/${g.id}`} className="text-body font-bold underline underline-offset-4">
                  {g.full_name}
                </Link>
                <span className="text-body"> · {capitalise(g.relationship)}</span>
                {g.is_primary && (
                  <span className="ml-2 inline-block whitespace-nowrap rounded-[6px] bg-brand-tint px-2 text-caption font-bold text-ink">Main contact</span>
                )}
                <p className="text-body">
                  <a href={`tel:${g.phone}`} className="underline underline-offset-4">
                    {formatPhone(g.phone)}
                  </a>
                  {g.email && <span className="[overflow-wrap:anywhere]"> · {g.email}</span>}
                </p>
                <p className={`text-caption ${g.consent_on ? "text-ink-muted" : "font-bold text-warning-ink"}`}>
                  {g.consent_on
                    ? `Consent: ${g.consent_method}, ${showDate(g.consent_on)}`
                    : "No consent recorded yet. Messages can't be sent until it is."}
                </p>
                <GuardianActions studentId={s.id} guardianId={g.id} name={g.full_name} isPrimary={g.is_primary} />
              </li>
            ))}
          </ul>
        )}
        <details className="mt-3" open={s.guardians.length === 0}>
          <summary className="inline-flex min-h-12 cursor-pointer items-center font-bold underline underline-offset-4">
            Add a parent or guardian
          </summary>
          <LinkGuardianForm studentId={s.id} first={s.guardians.length === 0} />
        </details>
      </Card>

      <Card title="Where the student is now">
        <p className="mt-1 text-body text-ink-muted">
          Records are never deleted. A student who leaves keeps their history.
        </p>
        <StatusForm studentId={s.id} status={s.status} />
      </Card>

      <Card title="ID card">
        {activeCard ? (
          <>
            <p className="mt-2 text-body">
              <strong>Working card</strong> since {dayOf(activeCard.issued_at)}.{" "}
              {activeCard.printed_at ? `Printed ${dayOf(activeCard.printed_at)}.` : "Not printed yet."}
            </p>
            <PrintOne studentId={s.id} />
            <details className="mt-3">
              <summary className="inline-flex min-h-12 cursor-pointer items-center font-bold underline underline-offset-4">
                Lost, damaged or stolen? Replace the card
              </summary>
              <ReissueForm studentId={s.id} />
            </details>
          </>
        ) : s.status === "active" ? (
          <>
            <p className="mt-2 text-body">No card yet.</p>
            <div className="mt-3">
              <ActionButton
                action={issueCard.bind(null, s.id)}
                label="Make a card"
                pendingLabel="Making the card…"
                className={`${primaryButtonClass} sm:w-auto`}
              />
            </div>
          </>
        ) : (
          <p className="mt-2 text-body text-ink-muted">
            {statusLabel[s.status]} students don&apos;t get a new card. If they still hold one, the gate will refuse it.
          </p>
        )}
        {blocked.length > 0 && (
          <>
            <h3 className="mt-4 text-body font-bold">Earlier cards (blocked)</h3>
            <ul className="mt-1 space-y-1 text-body text-ink-muted">
              {blocked.map((c) => (
                <li key={c.id}>
                  Made {dayOf(c.issued_at)}, blocked {dayOf(c.blocked_at!)}: {c.blocked_reason}
                </li>
              ))}
            </ul>
          </>
        )}
      </Card>

      <Card title="Student login">
        {s.login ? (
          <p className="mt-2 text-body">
            {s.full_name} has a login{s.login.status === "disabled" ? ", switched off" : ""}.{" "}
            <Link href={`/people/${s.login.user_id}`} className="font-bold underline underline-offset-4">
              Manage it
            </Link>
          </p>
        ) : s.status !== "active" ? (
          <p className="mt-2 text-body text-ink-muted">Only students at school can be given a login.</p>
        ) : (
          <>
            <p className="mt-1 text-body text-ink-muted">
              Optional. For now a student sees only their name and class; timetable and results come later.
            </p>
            <GiveLoginForm role="student" recordId={s.id} name={s.full_name} />
          </>
        )}
      </Card>
    </SchoolShell>
  );
}
