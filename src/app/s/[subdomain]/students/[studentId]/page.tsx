import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ActionButton } from "@/components/action-button";
import { EmptyState, Facts, IconTile, Pill, Row, RowList, toneClass } from "@/components/app";
import { Sheet, Tabs, Toast } from "@/components/app-client";
import { CardIcon, EditIcon, PeopleIcon, PlusIcon, PrintIcon } from "@/components/icons";
import { Bone, Loading } from "@/components/skeleton";
import { cardClass, pressClass, primaryButtonClass, secondaryButtonClass } from "@/components/ui";
import { formatPhone } from "@/lib/login-id";
import { capitalise, initials, statusLabel, type StudentRecord } from "@/lib/students";
import { signStudentPhotos } from "@/lib/supabase/admin";
import { ReissueForm, PrintOne } from "../../cards/card-controls";
import { cardLook } from "../../cards/card-assets";
import { CardPreview } from "../../cards/card-preview";
import { lagosToday } from "../../reports/report-query";
import { MessageList } from "../../messages/message-list";
import type { DayRow, SummaryRow } from "@/lib/attendance";
import { AttendanceTab } from "./attendance-tab";
import type { MessageRow } from "../../messages/parts";
import { SchoolShell } from "../../school-shell";
import { EarlyDismissalForm } from "../../today/gate-forms";
import { issueCard } from "../actions";
import { Avatar, showDate } from "../parts";
import { currentClasses, requireRecordsManager } from "../records";
import { listHref, readListQuery, StudentList, type Found } from "../student-list";
import { GiveLoginForm, GuardianActions, LinkGuardianForm, PhotoControls, StatusForm } from "./student-controls";

const SAVED: Record<string, string> = {
  added: "Student added. Now add their parent.",
  updated: "Details saved.",
  status: "Status saved.",
  photo: "Photo saved.",
  photo_removed: "Photo removed.",
  parent: "Parent added.",
  unlinked: "Parent removed from this student.",
  main: "Main contact changed.",
  card: "Card made. It's ready to print.",
  reissued: "Old card blocked. The new card is ready to print.",
  cleared: "Cleared to leave early today. The gate will show it at check-out.",
  excused: "Absence excused. It shows in every report.",
  unexcused: "Excuse removed.",
  "pass-failed": "The day pass couldn't be made. Check your internet connection and try again.",
};

type CardRow = {
  id: string;
  status: "active" | "blocked";
  issued_at: string;
  printed_at: string | null;
  blocked_at: string | null;
  blocked_reason: string | null;
};
const dayOf = (ts: string) => showDate(ts.slice(0, 10));

export default function StudentPage(props: PageProps<"/s/[subdomain]/students/[studentId]">) {
  return (
    <Suspense
      fallback={
        <Loading label="Loading the student's record">
          <div className="app-hero h-52" />
          <div className="mx-auto -mt-16 w-full max-w-6xl px-4 sm:px-6 lg:px-10">
            <Bone className="h-[560px] w-full rounded-[24px] xl:ml-auto xl:w-[calc(100%-460px)]" />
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
  const [{ subdomain, studentId }, raw] = await Promise.all([params, searchParams]);
  const { supabase, me, school } = await requireRecordsManager(subdomain);
  if (!/^[0-9a-f-]{36}$/.test(studentId)) notFound();

  // student_view() checks the school and writes "viewed" to the audit log (CLAUDE.md rule 4).
  const { data, error } = await supabase.rpc("student_view", { p_student_id: studentId });
  if (error?.code === "P0002" || (!error && !data)) notFound();
  if (error) throw new Error("The student's record could not be loaded.");
  const s = data as StudentRecord;

  // Wide screens also show the list beside the record, with the same search as before.
  const [{ year, classes }, look] = await Promise.all([currentClasses(supabase), cardLook(supabase, school)]);
  const query = readListQuery(raw, classes);
  const [{ data: list }, { data: cardRows }] = await Promise.all([
    supabase.rpc("students_find", {
      p_query: query.q || null,
      p_class_id: query.classId || null,
      p_status: query.status === "all" ? null : query.status,
    }),
    supabase.rpc("card_history", { p_student_id: s.id }),
  ]);
  const [{ data: dismissalRows }, { data: sentRows }] = await Promise.all([
    supabase.rpc("early_dismissal_today", { p_student_id: s.id }),
    supabase
      .from("message")
      .select("id, created_at, kind, channel, to_phone, body, status, not_sent_reason, attempts, error, fallback_of")
      .eq("student_id", s.id)
      .order("created_at", { ascending: false })
      .limit(10),
  ]);
  // Attendance (Stage 8): the chosen month, this term's totals and the month's holidays.
  const today = lagosToday();
  const month = typeof raw.month === "string" && /^\d{4}-\d{2}$/.test(raw.month) && raw.month <= today.slice(0, 7) ? raw.month : today.slice(0, 7);
  const monthEndDate = new Date(`${month}-01T12:00:00Z`);
  monthEndDate.setUTCMonth(monthEndDate.getUTCMonth() + 1);
  monthEndDate.setUTCDate(0);
  const monthEnd = monthEndDate.toISOString().slice(0, 10) < today ? monthEndDate.toISOString().slice(0, 10) : today;
  const { data: termRows } = year
    ? await supabase.from("term").select("number, starts_on, ends_on").eq("academic_year_id", year.id).order("number")
    : { data: [] };
  const termList = (termRows as { number: number; starts_on: string; ends_on: string }[] | null) ?? [];
  const term = termList.find((t) => t.starts_on <= today && today <= t.ends_on) ?? termList.filter((t) => t.starts_on <= today).at(-1);
  const [{ data: monthDays }, { data: holidayRows }, { data: termTotals }] = await Promise.all([
    supabase.rpc("attendance_days", { p_from: `${month}-01`, p_to: monthEnd, p_class_id: null, p_student_id: s.id }),
    supabase.from("non_school_day").select("day, name").gte("day", `${month}-01`).lte("day", monthEnd),
    term
      ? supabase.rpc("attendance_summary", {
          p_from: term.starts_on,
          p_to: today < term.ends_on ? today : term.ends_on,
          p_class_id: null,
          p_student_id: s.id,
        })
      : Promise.resolve({ data: [] }),
  ]);
  const attendance = (
    <AttendanceTab
      studentId={s.id}
      month={month}
      today={today}
      days={(monthDays as DayRow[] | null) ?? []}
      holidays={(holidayRows as { day: string; name: string }[] | null) ?? []}
      term={(termTotals as SummaryRow[] | null)?.[0] ?? null}
      termName={term ? ["", "First term", "Second term", "Third term"][term.number] : null}
      manager
    />
  );

  const sent: MessageRow[] = ((sentRows as Omit<MessageRow, "student_name" | "guardian_name">[] | null) ?? []).map((m) => ({
    ...m,
    student_name: null,
    guardian_name: null,
  }));
  const dismissal = (dismissalRows as { reason: string; by_name: string | null }[] | null)?.[0];
  const found = (list as Found[] | null) ?? [];
  const photos = await signStudentPhotos([s.photo_path ?? "", ...found.map((f) => f.photo_path ?? "")]);
  const photo = s.photo_path ? photos[s.photo_path] : null;
  const cards = (cardRows as CardRow[] | null) ?? [];
  const activeCard = cards.find((c) => c.status === "active");
  const blocked = cards.filter((c) => c.status === "blocked");
  const main = s.guardians.find((g) => g.is_primary) ?? s.guardians[0];
  const saved = typeof raw.saved === "string" ? SAVED[raw.saved] : undefined;
  const tab = typeof raw.tab === "string" ? raw.tab : s.guardians.length === 0 ? "parents" : "details";

  const addParent = (
    <Sheet
      label={s.guardians.length ? "Add another parent" : "Add a parent"}
      title={`Add a parent for ${s.full_name.split(" ")[0]}`}
      description="If the phone number is already on file (a brother's or sister's parent), that parent is linked."
      triggerClass={s.guardians.length ? secondaryButtonClass : primaryButtonClass}
      icon={<PlusIcon className="h-5 w-5" />}
      defaultOpen={raw.saved === "added"}
    >
      <LinkGuardianForm studentId={s.id} first={s.guardians.length === 0} />
    </Sheet>
  );
  const replaceCard = (
    <Sheet
      label="Replace card"
      title={`Replace ${s.full_name.split(" ")[0]}'s card`}
      description="The old card stops working the moment you confirm."
      triggerClass={secondaryButtonClass}
    >
      <ReissueForm studentId={s.id} />
    </Sheet>
  );

  const details = (
    <div className="space-y-5">
      <Facts
        items={[
          ["Class", s.class_label ?? "No class"],
          ["Admission number", s.admission_no],
          ["Date of birth", showDate(s.date_of_birth)],
          ["Gender", s.gender ? capitalise(s.gender) : "Not given"],
          ["Admitted", showDate(s.admission_date)],
          ["Status", statusLabel[s.status]],
        ]}
      />
      <Link href={`/students/${s.id}/edit`} className={secondaryButtonClass}>
        Edit details
      </Link>
      <section className="border-t border-line pt-5">
        <h3 className="font-bold">Photo</h3>
        <p className="mb-3 mt-1 text-caption text-ink-muted">Private. Shown only to staff allowed to see this student, and on the ID card.</p>
        <PhotoControls studentId={s.id} hasPhoto={!!s.photo_path} />
      </section>
      {s.status === "active" && (
        <section className="border-t border-line pt-5">
          <h3 className="font-bold">Leaving early today</h3>
          <p className="mb-3 mt-1 text-caption text-ink-muted">
            {dismissal
              ? `Cleared to leave early today${dismissal.by_name ? ` by ${dismissal.by_name}` : ""}: ${dismissal.reason}`
              : "If a parent collects them before closing time, clear them here so the gate officer knows."}
          </p>
          <Sheet
            label={dismissal ? "Change the reason" : "Clear to leave early"}
            title={`Let ${s.full_name.split(" ")[0]} leave early today`}
            description="Only for today. The gate shows the reason when they check out."
            triggerClass={secondaryButtonClass}
          >
            <EarlyDismissalForm studentId={s.id} reason={dismissal?.reason} />
          </Sheet>
        </section>
      )}
      <section className="border-t border-line pt-5">
        <h3 className="font-bold">Where the student is now</h3>
        <p className="mt-1 text-caption text-ink-muted">Records are never deleted. A student who leaves keeps their history.</p>
        <StatusForm studentId={s.id} status={s.status} />
      </section>
      <section className="border-t border-line pt-5">
        <h3 className="font-bold">Student login</h3>
        {s.login ? (
          <RowList className="mt-3 shadow-none ring-1 ring-line">
            <Row
              href={`/people/${s.login.user_id}`}
              lead={<IconTile tone="blue"><PeopleIcon /></IconTile>}
              title={s.login.status === "disabled" ? "Login switched off" : "Has a login"}
              detail="Manage it"
            />
          </RowList>
        ) : s.status !== "active" ? (
          <p className="mt-1 text-body text-ink-muted">Only students at school can be given a login.</p>
        ) : (
          <>
            <p className="mt-1 text-caption text-ink-muted">Optional. For now a student sees only their name and class.</p>
            <GiveLoginForm role="student" recordId={s.id} name={s.full_name} />
          </>
        )}
      </section>
    </div>
  );

  const parents = (
    <div className="space-y-4">
      {s.guardians.length === 0 ? (
        <EmptyState title="No parent yet" icon={<PeopleIcon />}>
          Every student needs at least one parent or guardian with a phone number.
        </EmptyState>
      ) : (
        <ul className="space-y-3">
          {s.guardians.map((g, i) => (
            <li key={g.id} className="rounded-[20px] bg-surface-sunk p-3">
              <div className="flex items-center gap-3">
                <Link href={`/guardians/${g.id}`} className={`flex min-w-0 flex-1 items-center gap-3 rounded-[14px] ${pressClass}`}>
                  <span className={`grid h-12 w-12 shrink-0 place-items-center rounded-[16px] font-display text-[15px] ${toneClass(i % 2 ? "blue" : "brand")}`} aria-hidden>
                    {initials(g.full_name)}
                  </span>
                  <span className="min-w-0">
                    <span className="block font-bold [overflow-wrap:anywhere]">{g.full_name}</span>
                    <span className="block text-caption text-ink-muted">
                      {capitalise(g.relationship)}
                      {g.is_primary ? " · main contact" : ""}
                    </span>
                  </span>
                </Link>
                <a
                  href={`tel:${g.phone}`}
                  aria-label={`Call ${g.full_name}, ${formatPhone(g.phone)}`}
                  className={`grid h-12 w-12 shrink-0 place-items-center rounded-full bg-surface text-brand shadow-panel ${pressClass}`}
                >
                  <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth={2.2} aria-hidden>
                    <path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2z" />
                  </svg>
                </a>
              </div>
              <div className="mt-2 flex flex-wrap items-center gap-2 pl-[60px]">
                <span className="text-caption text-ink-muted">{formatPhone(g.phone)}</span>
                {g.consent_on ? (
                  <Pill tone="brand">Consent recorded</Pill>
                ) : (
                  <Pill tone="gold">No consent yet</Pill>
                )}
              </div>
              <div className="pl-[48px]">
                <GuardianActions studentId={s.id} guardianId={g.id} name={g.full_name} isPrimary={g.is_primary} />
              </div>
            </li>
          ))}
        </ul>
      )}
      {addParent}
    </div>
  );

  const idCard = (
    <div className="space-y-5">
      {activeCard ? (
        <>
          <CardPreview
            design={look.design}
            school={look.preview}
            student={{ name: s.full_name, classLabel: s.class_label, admissionNo: s.admission_no }}
            photoUrl={photo}
            caption={null}
          />
          <p className="text-center">
            <Pill tone="brand">
              Working since {dayOf(activeCard.issued_at)}
              {activeCard.printed_at ? ` · printed ${dayOf(activeCard.printed_at)}` : " · not printed yet"}
            </Pill>
          </p>
          <PrintOne studentId={s.id} />
          {replaceCard}
          <section className="border-t border-line pt-5">
            <h3 className="font-bold">Forgot their card today?</h3>
            <p className="mb-3 mt-1 text-caption text-ink-muted">
              Print a day pass. It works at the gate today only, and their card keeps working.
            </p>
            <a href={`/cards/day-pass?student=${s.id}`} className={secondaryButtonClass}>
              <PrintIcon className="h-5 w-5" />
              Print a day pass
            </a>
          </section>
        </>
      ) : s.status === "active" ? (
        <EmptyState
          title="No card yet"
          icon={<CardIcon />}
          action={<ActionButton action={issueCard.bind(null, s.id)} label="Make a card" pendingLabel="Making the card…" className={primaryButtonClass} />}
        >
          Make a card, then print it.
        </EmptyState>
      ) : (
        <EmptyState title="No new card" icon={<CardIcon />}>
          {statusLabel[s.status]} students don&apos;t get a new card. If they still hold one, the gate will refuse it.
        </EmptyState>
      )}
      {blocked.length > 0 && (
        <section>
          <h3 className="font-bold">Earlier cards (blocked)</h3>
          <ul className="mt-2 space-y-1.5 text-caption text-ink-muted">
            {blocked.map((c) => (
              <li key={c.id}>
                Made {dayOf(c.issued_at)}, blocked {dayOf(c.blocked_at!)}: {c.blocked_reason}
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );

  return (
    <SchoolShell
      school={school}
      me={me}
      current="students"
      wide
      title={s.full_name}
      subtitle={`${s.class_label ?? "No class"} · ${s.admission_no}`}
      back={{ href: listHref("/students", query), label: "Back to students" }}
    >
      {saved && <Toast message={saved} />}
      <div className="grid grid-cols-1 items-start gap-5 xl:grid-cols-[minmax(360px,440px)_minmax(0,1fr)]">
        <div className="hidden xl:block">
          <StudentList found={found} photos={photos} query={query} selectedId={s.id} hasYear={!!year} />
        </div>
        <article className={`${cardClass} pt-0`}>
          <div className="grid justify-items-center text-center">
            <div className="-mt-10 rounded-[30px] bg-surface p-1.5 shadow-lift">
              <Avatar name={s.full_name} url={photo} size="lg" />
            </div>
            <p className="mt-3">
              <Pill tone={s.status === "active" ? "brand" : "gold"}>{statusLabel[s.status]}</Pill>
            </p>
            {/* Quick actions. */}
            <div className="mt-4 grid w-full max-w-md grid-cols-3 gap-2.5">
              <QuickButton href={main ? `tel:${main.phone}` : undefined} label="Call parent" icon={<PhoneIcon />} />
              <QuickButton
                href={activeCard ? `/cards/print?which=student&student=${s.id}&format=sheet` : undefined}
                label="Print card"
                icon={<PrintIcon />}
              />
              <QuickButton href={`/students/${s.id}/edit`} label="Edit details" icon={<EditIcon />} />
            </div>
          </div>
          <div className="mt-5">
            <Tabs
              // A link to another tab (?tab=attendance) opens it, even when the page was open before.
              key={tab}
              label={`${s.full_name}'s record`}
              initial={tab}
              tabs={[
                { key: "details", label: "Details", content: details },
                {
                  key: "parents",
                  label: `Parents (${s.guardians.length})`,
                  content: (
                    <>
                      {parents}
                      <section className="mt-6 border-t border-line pt-5">
                        <h3 className="mb-3 font-bold">Messages to parents</h3>
                        <MessageList rows={sent} empty="No messages yet. They appear here after the gate scans this student." />
                      </section>
                    </>
                  ),
                },
                { key: "attendance", label: "Attendance", content: attendance },
                { key: "card", label: "ID card", content: idCard },
              ]}
            />
          </div>
        </article>
      </div>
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

/** A round icon button with a label under it (the row under the student's photo). */
function QuickButton({ href, label, icon }: { href?: string; label: string; icon: React.ReactNode }) {
  const body = (
    <>
      <span className="grid h-12 w-12 place-items-center rounded-full bg-surface text-brand shadow-panel">{icon}</span>
      {label}
    </>
  );
  const box = `grid justify-items-center gap-1.5 rounded-[20px] bg-surface-sunk px-1 py-3 text-caption font-bold ${pressClass}`;
  if (!href) {
    return (
      <span className={`${box} opacity-50`} aria-disabled="true">
        {body}
      </span>
    );
  }
  return href.startsWith("tel:") || href.startsWith("/cards/print") ? (
    <a href={href} className={`${box} hover:bg-line`}>
      {body}
    </a>
  ) : (
    <Link href={href} className={`${box} hover:bg-line`}>
      {body}
    </Link>
  );
}
