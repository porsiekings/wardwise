import { Suspense } from "react";
import { redirect } from "next/navigation";
import {
  BigStat,
  Count,
  EmptyState,
  greeting,
  IconTile,
  MiniStat,
  Pill,
  QuickAction,
  QuickActions,
  Row,
  RowList,
  SectionTitle,
  todayInLagos,
  type Tone,
} from "@/components/app";
import { CountUp, LiveRefresh, Toast } from "@/components/app-client";
import {
  CameraIcon,
  ChatIcon,
  ClassesIcon,
  ClockIcon,
  GateIcon,
  LogIcon,
  PeopleIcon,
  PlusIcon,
  PrintIcon,
  SearchIcon,
  ShieldIcon,
  StudentsIcon,
  UploadIcon } from "@/components/icons";
import { Bone, Loading } from "@/components/skeleton";
import { cardClass, textButtonClass } from "@/components/ui";
import Link from "next/link";
import { isPeopleManager } from "@/lib/roles";
import { signStaffPhotos, signStudentPhotos } from "@/lib/supabase/admin";
import { classLabel, initials, type Level } from "@/lib/students";
import { rateText } from "@/lib/attendance";
import { absenceText, familyStatusText, lastScanText, type FamilyState } from "@/lib/today";
import { lagosToday } from "../reports/report-query";
import { describe, ENTRY_COLUMNS, kindOf, type Entry } from "../audit/describe";
import { KIND } from "../audit/kinds";
import { requireMember, schoolOrNotFound, type Me } from "../member";
import { groupTeaching } from "@/lib/teaching";
import { FamilyCards } from "./family-cards";
import { PushCard } from "./push-card";
import { PhotoReminder } from "../your-photo/reminder";
import { SchoolShell } from "../school-shell";

// Each role's home (Option E, 28 October 2026).
export default function HomePage(props: PageProps<"/s/[subdomain]/home">) {
  return (
    <Suspense fallback={<HomeSkeleton />}>
      <Home params={props.params} searchParams={props.searchParams} />
    </Suspense>
  );
}

type Client = Awaited<ReturnType<typeof requireMember>>["supabase"];
type Summary = {
  students: number;
  classes: number;
  cards_to_print: number;
  without_consent: number;
  without_parent: number;
  has_year: boolean;
};

const firstName = (me: Me) => me.full_name.split(" ")[0];
const plural = (n: number, one: string, many: string) => (n === 1 ? one : many);


const timeOrDay = (iso: string) => {
  const d = new Date(iso);
  const day = (x: Date) => x.toLocaleDateString("en-NG", { timeZone: "Africa/Lagos" });
  return day(d) === day(new Date())
    ? d.toLocaleTimeString("en-NG", { timeZone: "Africa/Lagos", hour: "numeric", minute: "2-digit" })
    : d.toLocaleDateString("en-NG", { timeZone: "Africa/Lagos", day: "numeric", month: "short" });
};

async function Home({
  params,
  searchParams,
}: {
  params: Promise<{ subdomain: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [{ subdomain }, query] = await Promise.all([params, searchParams]);
  const school = await schoolOrNotFound(subdomain);
  const { supabase, me } = await requireMember(subdomain);
  // Gate officers go straight to scanning (FR-5.1).
  if (me.role === "gate_officer") redirect("/gate");
  const manager = isPeopleManager(me.role);
  // Step 9: a parent's own banner behind the header and their photo beside the greeting.
  let banner: string | null = null;
  let lead: React.ReactNode = undefined;
  if (me.role === "parent") {
    const { data: row } = await supabase.from("school_member").select("banner_path").eq("user_id", me.user_id).maybeSingle();
    const bannerPath = (row as { banner_path: string | null } | null)?.banner_path ?? null;
    const links = await signStaffPhotos([me.photo_path, bannerPath].filter(Boolean) as string[]);
    banner = bannerPath ? (links[bannerPath] ?? null) : null;
    const photo = me.photo_path ? links[me.photo_path] : null;
    lead = (
      <Link href="/my-profile" className="relative shrink-0 rounded-full" aria-label={photo ? "Change your photo and banner" : "Add your photo and banner"}>
        {photo ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={photo} alt="" width={64} height={64} className="h-16 w-16 rounded-full object-cover shadow-[0_0_0_3px_white]" />
        ) : (
          <span aria-hidden className="grid h-16 w-16 place-items-center rounded-full bg-white font-display text-[22px] font-extrabold text-brand">
            {initials(me.full_name)}
          </span>
        )}
        <span aria-hidden className="absolute -bottom-1 -right-1 grid h-7 w-7 place-items-center rounded-full bg-cta text-ink shadow-[0_0_0_3px_white]">
          <CameraIcon className="h-4 w-4" />
        </span>
      </Link>
    );
  }

  return (
    <SchoolShell
      school={school}
      me={me}
      current="home"
      wide={manager}
      title={greeting(firstName(me))}
      subtitle={todayInLagos()}
      hero={!me.photo_path && (manager || me.role === "teacher") ? <PhotoReminder /> : undefined}
      banner={banner}
      lead={lead}
    >
      {query.saved === "banner" && <Toast message="Your banner is saved. Only you see it." />}
      {query.password === "changed" && <Toast message="Your new password is saved." />}
      {query.photo === "added" && <Toast message="Your photo is saved. Welcome to Wardwise." />}
      {query.photo === "saved" && <Toast message="Your photo is saved." />}
      {manager ? (
        <ManagerHome supabase={supabase} />
      ) : me.role === "teacher" ? (
        <TeacherHome supabase={supabase} me={me} />
      ) : (
        <FamilyHome supabase={supabase} me={me} />
      )}
    </SchoolShell>
  );
}

// ---------- Proprietor and school admins ----------

type Overview = {
  school_day: boolean;
  in_school: number;
  left_school: number;
  late: number;
  not_arrived: number;
  manual: number;
  failed_messages: number;
  waiting_messages: number;
  last_scan_at: string | null;
  last_scan_gate: string | null;
  absence_auto: boolean;
  absence_at: string | null;
  absence_sent_count: number | null;
  absence_sent_at: string | null;
};

/** The morning at a glance (FR-14.1): live, refreshing itself while the page is open. */
function RightNow({ now, weeks, today }: { now: Overview; weeks: { week_start: string; attended: number }[]; today: string }) {
  return (
    <section aria-labelledby="right-now">
      {/* The first heading sits on the school-colour header, so it's white. */}
      <div className="on-brand mb-2.5 flex min-h-11 items-center justify-between gap-3 px-1 text-on-brand">
        <h2 id="right-now" className="text-[19px] font-bold leading-tight">
          Right now
        </h2>
        <LiveRefresh />
      </div>
      {now.school_day ? (
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          <MiniStat value={now.in_school} label="in school" tone="brand" icon={<StudentsIcon />} href="/today?tab=in" />
          <MiniStat value={now.left_school} label="gone home" tone="blue" icon={<GateIcon />} href="/today?tab=out" />
          <MiniStat value={now.late} label="late" tone="gold" icon={<ClockIcon />} href="/today?tab=in" />
          <MiniStat value={now.not_arrived} label="not in yet" tone="red" icon={<StudentsIcon />} href="/today?tab=absent" />
        </div>
      ) : (
        <p className={`${cardClass} font-bold`}>
          No school today.{now.in_school + now.left_school > 0 ? ` ${now.in_school + now.left_school} scanned at the gate anyway.` : ""}
        </p>
      )}
      <RowList className="mt-3">
        <Row
          href={now.failed_messages ? "/messages?status=failed" : "/messages"}
          lead={
            <IconTile tone={now.failed_messages ? "red" : "brand"}>
              <ChatIcon />
            </IconTile>
          }
          title={
            now.failed_messages
              ? `${now.failed_messages} parent ${now.failed_messages === 1 ? "message" : "messages"} failed today`
              : "Parent messages: none failed today"
          }
          detail={now.waiting_messages ? `${now.waiting_messages} waiting to go` : "Practice mode: nothing reaches a real phone"}
          trail={now.failed_messages ? <Count n={now.failed_messages} tone="red" /> : undefined}
        />
        <Row
          href="/today"
          lead={
            <IconTile tone="gold">
              <ShieldIcon />
            </IconTile>
          }
          title="Absence alerts"
          detail={absenceText(now)}
        />
        <Row
          href="/today?tab=entries"
          lead={
            <IconTile tone="blue">
              <GateIcon />
            </IconTile>
          }
          title={lastScanText(now.last_scan_at, now.last_scan_gate, new Date(), today)}
          detail={now.manual ? `${now.manual} manual ${now.manual === 1 ? "entry" : "entries"} today` : "No manual entries today"}
        />
      </RowList>
      {weeks.length > 1 && (
        <Link
          href="/reports?range=term"
          className={`${cardClass} mt-3 flex items-end justify-between gap-4 hover:bg-surface-sunk`}
        >
          <span>
            <span className="block font-bold">Attendance, last {weeks.length} weeks</span>
            <span className="block text-caption text-ink-muted">This week {rateText(weeks.at(-1)!.attended)}</span>
            <span className="sr-only">Each week: {weeks.map((w) => rateText(w.attended)).join(", ")}.</span>
          </span>
          <span aria-hidden className="flex h-12 items-end gap-1.5">
            {weeks.map((w) => (
              <span key={w.week_start} className="w-4 rounded-t-[4px] bg-brand" style={{ height: `${Math.max(6, Number(w.attended))}%` }} />
            ))}
          </span>
        </Link>
      )}
    </section>
  );
}


async function ManagerHome({ supabase }: { supabase: Client }) {
  const today = lagosToday();
  const fourWeeksAgo = new Date(`${today}T12:00:00Z`);
  fourWeeksAgo.setUTCDate(fourWeeksAgo.getUTCDate() - 27);
  const [{ data }, { data: log }, { data: statusData }, { data: budgetData }, { data: overviewData }, { data: weekData }] = await Promise.all([
    supabase.rpc("dashboard_summary"),
    // Sign-ins are left out here (they're in the full audit log): the home page shows work done.
    supabase
      .from("audit_log")
      .select(ENTRY_COLUMNS)
      .neq("action", "signed_in")
      .order("at", { ascending: false })
      .order("id", { ascending: false })
      .limit(5),
    supabase.rpc("gate_status"),
    supabase.rpc("message_budget_status"),
    supabase.rpc("today_overview"),
    supabase.rpc("attendance_weekly", { p_from: fourWeeksAgo.toISOString().slice(0, 10), p_to: today, p_class_id: null }),
  ]);
  // Step 6: certificates of people who have left should be deleted.
  const { data: recordCounts } = await supabase.rpc("staff_record_counts");
  const leftWithRecords = ((recordCounts as { user_id: string; disabled: boolean }[] | null) ?? []).filter((r) => r.disabled);
  // Step 9: children's photos sent by parents, waiting for the school.
  const { data: photosWaiting } = await supabase.rpc("photo_requests_waiting");
  const photoCount = ((photosWaiting as unknown[] | null) ?? []).length;
  const now = (overviewData as Overview[] | null)?.[0];
  const weeks = (weekData as { week_start: string; attended: number; late: number }[] | null) ?? [];
  const budget = (budgetData as { used: number; budget: number | null; level: string }[] | null)?.[0];
  const gateReady = !!(statusData as { ready: boolean }[] | null)?.[0]?.ready;
  const s = (data as Summary[] | null)?.[0] ?? {
    students: 0,
    classes: 0,
    cards_to_print: 0,
    without_consent: 0,
    without_parent: 0,
    has_year: false,
  };
  const printed = s.students - s.cards_to_print;

  const todo: { title: string; detail: string; href: string; tone: Tone; Icon: typeof PrintIcon; count?: number }[] = [];
  if (!s.has_year) todo.push({ title: "Set up the school year", detail: "Classes and students belong to it", href: "/classes", tone: "blue", Icon: ClassesIcon });
  else if (s.classes === 0) todo.push({ title: "Add your classes", detail: "JSS 1 to SS 3, with their arms", href: "/classes", tone: "blue", Icon: ClassesIcon });
  else if (s.students === 0) todo.push({ title: "Add your students", detail: "Import your register in one go", href: "/students/import", tone: "brand", Icon: UploadIcon });
  if (photoCount > 0) {
    todo.push({ title: "Photos to approve", detail: "Children's photos sent by their parents", href: "/students/photos", tone: "blue", Icon: CameraIcon, count: photoCount });
  }
  if (leftWithRecords.length > 0) {
    todo.push({
      title: "Delete certificates of staff who left",
      detail: `${plural(leftWithRecords.length, "Someone who has left still has", "People who have left still have")} certificates stored`,
      href: leftWithRecords.length === 1 ? `/people/${leftWithRecords[0].user_id}/records` : "/people",
      tone: "red",
      Icon: ShieldIcon,
      count: leftWithRecords.length,
    });
  }
  if (!gateReady) todo.push({ title: "Set the school times", detail: "The gate needs them to mark late arrivals", href: "/settings/times", tone: "gold", Icon: ClockIcon });
  if (budget && (budget.level === "near" || budget.level === "reached")) {
    todo.push({
      title: budget.level === "reached" ? "Monthly message limit reached" : "Message limit nearly reached",
      detail: `${budget.used} of ${budget.budget} messages used this month`,
      href: "/settings/messages",
      tone: "red",
      Icon: ShieldIcon,
    });
  }
  if (s.cards_to_print > 0) todo.push({ title: "Print ID cards", detail: "New students and replaced cards", href: "/cards", tone: "gold", Icon: PrintIcon, count: s.cards_to_print });
  if (s.without_consent > 0) todo.push({ title: "Record parents' consent", detail: "Needed before any message is sent", href: "/students", tone: "red", Icon: ShieldIcon, count: s.without_consent });
  if (s.without_parent > 0) todo.push({ title: "Add a parent", detail: `${plural(s.without_parent, "A student has", "Students have")} no parent on file`, href: "/students", tone: "brand", Icon: PeopleIcon, count: s.without_parent });

  const entries = (log as Entry[] | null) ?? [];

  return (
    <>
      {gateReady && now && s.students > 0 && <RightNow now={now} weeks={weeks} today={today} />}

      <SectionTitle>Your school</SectionTitle>
      <div className="grid gap-3 md:grid-cols-[1.15fr_1fr]">
        <BigStat
          label="Students at school"
          value={s.students}
          share={s.students ? (printed / s.students) * 100 : 0}
          shareLabel="carded"
          note={`${printed} ${plural(printed, "has a", "have")} printed ${plural(printed, "card", "cards")}`}
        />
        <div className="grid grid-cols-3 gap-3">
          <MiniStat value={s.cards_to_print} label="cards to print" tone="gold" icon={<PrintIcon />} href="/cards" />
          <MiniStat value={s.classes} label="classes" tone="blue" icon={<ClassesIcon />} href="/classes" />
          <MiniStat value={s.without_consent} label="need consent" tone="red" icon={<ShieldIcon />} href="/students" />
        </div>
      </div>

      <SectionTitle>Quick actions</SectionTitle>
      <QuickActions>
        <QuickAction href="/gate" label="Open the gate" tone="brand" icon={<GateIcon />} />
        <QuickAction href="/students/new" label="Add a student" tone="blue" icon={<PlusIcon />} />
        <QuickAction href="/cards" label="Print cards" tone="gold" icon={<PrintIcon />} />
        <QuickAction href="/students/import" label="Import register" tone="purple" icon={<UploadIcon />} />
        <QuickAction href="/students" label="Find a student" tone="red" icon={<SearchIcon />} />
      </QuickActions>

      <div className="grid gap-x-6 lg:grid-cols-2">
        <section>
          <SectionTitle>Needs attention</SectionTitle>
          {todo.length === 0 ? (
            <div className={cardClass}>
              <EmptyState title="All done for today" icon={<ShieldIcon />}>
                Nothing needs your attention right now.
              </EmptyState>
            </div>
          ) : (
            <RowList>
              {todo.map((t) => (
                <Row
                  key={t.title}
                  href={t.href}
                  lead={
                    <IconTile tone={t.tone}>
                      <t.Icon />
                    </IconTile>
                  }
                  title={t.title}
                  detail={t.detail}
                  trail={t.count !== undefined ? <Count n={t.count} tone={t.tone} /> : undefined}
                />
              ))}
            </RowList>
          )}
        </section>
        <section>
          <SectionTitle
            action={
              <Link href="/audit" className={textButtonClass}>
                See all
              </Link>
            }
          >
            Activity
          </SectionTitle>
          {entries.length === 0 ? (
            <div className={cardClass}>
              <EmptyState title="Nothing yet" icon={<LogIcon />}>
                What people do in Wardwise will show here.
              </EmptyState>
            </div>
          ) : (
            <RowList>
              {entries.map((e) => {
                const k = KIND[kindOf(e.action)];
                return (
                  <Row
                    key={e.id}
                    lead={
                      <IconTile tone={k.tone}>
                        <k.Icon />
                      </IconTile>
                    }
                    title={describe(e)}
                    detail={timeOrDay(e.at)}
                  />
                );
              })}
            </RowList>
          )}
        </section>
      </div>
    </>
  );
}

// ---------- Teachers ----------

async function TeacherHome({ supabase, me }: { supabase: Client; me: Me }) {
  const { data: classRows } = await supabase
    .from("class")
    .select("id, level, arm, academic_year!inner(is_current)")
    .eq("class_teacher_id", me.user_id)
    .eq("academic_year.is_current", true)
    .order("level")
    .order("arm");
  const classes = (classRows as { id: string; level: Level; arm: string }[] | null) ?? [];
  const { data: pupils } = classes.length
    ? await supabase.from("student").select("class_id").in("class_id", classes.map((c) => c.id)).eq("status", "active")
    : { data: [] };
  const count = (id: string) => ((pupils as { class_id: string }[] | null) ?? []).filter((p) => p.class_id === id).length;
  // Their own class today, live (owner, 11 November 2026).
  const { data: todayRows } = classes.length ? await supabase.rpc("my_class_today") : { data: [] };
  const today = (todayRows as { student_id: string; full_name: string; class_label: string | null; state: FamilyState; first_in: string | null; last_out: string | null; late: boolean; school_day: boolean }[] | null) ?? [];
  const notIn = today.filter((t) => t.state === "none");
  const teaching = await myTeaching(supabase, me.user_id);
  const youTeach = teaching.length > 0 && (
    <>
      <SectionTitle action={<Link href="/profile" className={textButtonClass}>My profile</Link>}>You teach</SectionTitle>
      <RowList>
        {teaching.map((t) => (
          <Row key={t.subjectId} lead={<IconTile tone="gold"><ClassesIcon /></IconTile>} title={t.subject} detail={t.classes.join(", ")} />
        ))}
      </RowList>
    </>
  );

  if (classes.length === 0) {
    return (
      <>
        <div className={cardClass}>
          <EmptyState title="No class of your own" icon={<ClassesIcon />}>
            Your school admin chooses class teachers on the Classes page.
          </EmptyState>
        </div>
        {youTeach}
      </>
    );
  }
  return (
    <>
      {today.length > 0 && (
        <section aria-labelledby="class-now">
          <div className="on-brand mb-2.5 flex min-h-11 items-center justify-between gap-3 px-1 text-on-brand">
            <h2 id="class-now" className="text-[19px] font-bold leading-tight">
              Your class right now
            </h2>
            <LiveRefresh />
          </div>
          {today[0].school_day ? (
            <>
              <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
                <MiniStat value={today.filter((t) => t.state === "in").length} label="in school" tone="brand" icon={<StudentsIcon />} />
                <MiniStat value={today.filter((t) => t.late).length} label="late" tone="gold" icon={<ClockIcon />} />
                <MiniStat value={notIn.length} label="not in yet" tone="red" icon={<StudentsIcon />} />
                <MiniStat value={today.filter((t) => t.state === "out").length} label="gone home" tone="blue" icon={<GateIcon />} />
              </div>
              {notIn.length > 0 && (
                <>
                  <SectionTitle>Not in yet</SectionTitle>
                  <RowList>
                    {notIn.slice(0, 10).map((t) => (
                      <Row key={t.student_id} title={t.full_name} detail={t.class_label ?? undefined} />
                    ))}
                  </RowList>
                  {notIn.length > 10 && <p className="mt-2 px-1 text-caption text-ink-muted">And {notIn.length - 10} more: see My class.</p>}
                </>
              )}
            </>
          ) : (
            <p className={`${cardClass} font-bold`}>No school today.</p>
          )}
        </section>
      )}

      <SectionTitle>{classes.length === 1 ? "Your class" : "Your classes"}</SectionTitle>
      <div className="grid gap-3 sm:grid-cols-2">
        {classes.map((c) => (
          <Link key={c.id} href="/my-class" className="block rounded-[24px] bg-surface p-5 shadow-panel transition-transform active:scale-[0.98]">
            <IconTile tone="brand" size="lg">
              <ClassesIcon />
            </IconTile>
            <p className="mt-3 font-display text-[30px] leading-none">{classLabel(c.level, c.arm)}</p>
            <p className="mt-2 text-body text-ink-muted">
              <CountUp value={count(c.id)} /> {plural(count(c.id), "student", "students")}
            </p>
          </Link>
        ))}
      </div>
      <RowList className="mt-3">
        <Row href="/my-class" lead={<IconTile tone="brand"><StudentsIcon /></IconTile>} title="See the class list" detail="Names and photos" />
      </RowList>
      {youTeach}
    </>
  );
}

/** What this teacher teaches, in this school year: "Mathematics: JSS 1A, JSS 1B" (step 6). */
async function myTeaching(supabase: Client, userId: string) {
  const [{ data: rows }, { data: subjects }, { data: classRows }] = await Promise.all([
    supabase.from("teaching").select("subject_id, class_id").eq("teacher_id", userId),
    supabase.from("subject").select("id, name"),
    supabase.from("class").select("id, level, arm, academic_year!inner(is_current)").eq("academic_year.is_current", true),
  ]);
  const byClass = new Map(((classRows as { id: string; level: Level; arm: string }[] | null) ?? []).map((c) => [c.id, c]));
  const byName = new Map(((subjects as { id: string; name: string }[] | null) ?? []).map((x) => [x.id, x.name]));
  return groupTeaching(
    ((rows as { subject_id: string; class_id: string }[] | null) ?? [])
      .filter((t) => byClass.has(t.class_id) && byName.has(t.subject_id))
      .map((t) => {
        const c = byClass.get(t.class_id)!;
        return { subject_id: t.subject_id, subject: byName.get(t.subject_id)!, class_id: t.class_id, level: c.level, arm: c.arm };
      }),
  );
}

// ---------- Parents and students ----------

async function FamilyHome({ supabase, me }: { supabase: Client; me: Me }) {
  // A parent sees their own children; a student sees themselves (names and classes only for now).
  // Each child today, from the gate records the family may already see (PRD flow 7.4).
  const { data } = await supabase.rpc("my_family_today");
  const family =
    (data as {
      student_id: string;
      full_name: string;
      class_label: string | null;
      state: FamilyState;
      first_in: string | null;
      last_out: string | null;
      late: boolean;
    }[] | null) ?? [];
  const parent = me.role === "parent";
  // Step 9: the children's approved photos, and whether a new one is waiting for the school.
  const { data: photoRows } = await supabase.from("student").select("id, photo_path").in("id", family.map((c) => c.student_id));
  const paths = new Map(((photoRows as { id: string; photo_path: string | null }[] | null) ?? []).map((r) => [r.id, r.photo_path]));
  const childLinks = await signStudentPhotos([...paths.values()].filter(Boolean) as string[]);
  const { data: waitingRows } = parent
    ? await supabase.from("photo_request").select("student_id").eq("status", "waiting")
    : { data: [] };
  const waiting = new Set(((waitingRows as { student_id: string }[] | null) ?? []).map((r) => r.student_id));
  // Step 7: new chat messages for a parent.
  const { data: unreadData } = parent ? await supabase.rpc("chat_unread_count") : { data: 0 };
  const unread = Number(unreadData) || 0;

  if (family.length === 0) {
    return (
      <div className={cardClass}>
        <EmptyState title="Nothing here yet" icon={<StudentsIcon />}>
          {parent ? "No children are linked to your account yet. Please contact the school office." : "Your record isn't ready yet. Please ask the school office."}
        </EmptyState>
      </div>
    );
  }
  // The alerts card comes first: it sits on the coloured header, and the children follow on the
  // calm background, so their heading is always readable (owner, 25 November 2026).
  return (
    <>
      {parent && <PushCard />}
      {parent && (
        <RowList className="mt-4">
          <Row
            href="/chats"
            lead={<IconTile tone="brand"><ChatIcon /></IconTile>}
            title={unread ? `${unread} new ${unread === 1 ? "message" : "messages"}` : "Chats"}
            detail={unread ? "From your child's teachers or the school" : "Write to your child's teachers and the school"}
            trail={unread ? <Count n={unread} tone="brand" /> : undefined}
          />
        </RowList>
      )}
      <SectionTitle>{parent ? "Your children" : "Your class"}</SectionTitle>
      <FamilyCards
        label={parent ? "Your children" : "You"}
        cards={family.map((c) => ({
          id: c.student_id,
          name: c.full_name,
          initials: initials(c.full_name),
          classLabel: c.class_label ?? "Class not set yet",
          href: `/children/${c.student_id}`,
          photo: paths.get(c.student_id) ? (childLinks[paths.get(c.student_id)!] ?? null) : null,
          note: waiting.has(c.student_id) ? "New photo waiting for the school" : undefined,
          status: (
            <Pill tone={c.state === "in" ? (c.late ? "gold" : "brand") : c.state === "out" ? "blue" : "grey"}>
              {familyStatusText(c.state, c.first_in, c.last_out, c.late)}
            </Pill>
          ),
        }))}
      />
    </>
  );
}

function HomeSkeleton() {
  return (
    <Loading label="Loading your home page">
      <div className="app-hero h-48" />
      <div className="mx-auto -mt-16 w-full max-w-6xl px-4 sm:px-6 lg:px-10">
        <div className="grid gap-3 md:grid-cols-[1.15fr_1fr]">
          <Bone className="h-40 rounded-[24px]" />
          <div className="grid grid-cols-3 gap-3">
            <Bone className="h-40 rounded-[20px]" />
            <Bone className="h-40 rounded-[20px]" />
            <Bone className="h-40 rounded-[20px]" />
          </div>
        </div>
        <Bone className="mt-8 h-56 w-full rounded-[24px]" />
      </div>
    </Loading>
  );
}
