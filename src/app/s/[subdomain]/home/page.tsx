import { Suspense } from "react";
import { redirect } from "next/navigation";
import {
  BigStat,
  Count,
  EmptyState,
  greeting,
  IconTile,
  MiniStat,
  QuickAction,
  QuickActions,
  Row,
  RowList,
  SectionTitle,
  todayInLagos,
  toneClass,
  type Tone,
} from "@/components/app";
import { CountUp, Toast } from "@/components/app-client";
import {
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
import { classLabel, initials, type Level } from "@/lib/students";
import { describe, ENTRY_COLUMNS, kindOf, type Entry } from "../audit/describe";
import { KIND } from "../audit/kinds";
import { requireMember, schoolOrNotFound, type Me } from "../member";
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

  return (
    <SchoolShell
      school={school}
      me={me}
      current="home"
      wide={manager}
      title={greeting(firstName(me))}
      subtitle={todayInLagos()}
    >
      {query.password === "changed" && <Toast message="Your new password is saved." />}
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

async function ManagerHome({ supabase }: { supabase: Client }) {
  const [{ data }, { data: log }, { data: gateData }, { data: statusData }, { data: budgetData }] = await Promise.all([
    supabase.rpc("dashboard_summary"),
    // Sign-ins are left out here (they're in the full audit log): the home page shows work done.
    supabase
      .from("audit_log")
      .select(ENTRY_COLUMNS)
      .neq("action", "signed_in")
      .order("at", { ascending: false })
      .order("id", { ascending: false })
      .limit(5),
    supabase.rpc("gate_today_summary"),
    supabase.rpc("gate_status"),
    supabase.rpc("message_budget_status"),
  ]);
  const budget = (budgetData as { used: number; budget: number | null; level: string }[] | null)?.[0];
  const gate = (gateData as { in_school: number; left_school: number; late: number; not_arrived: number }[] | null)?.[0];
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

      {gateReady && gate && s.students > 0 && (
        <>
          <SectionTitle action={<Link href="/today" className={textButtonClass}>See today</Link>}>Today at the gate</SectionTitle>
          <div className="grid grid-cols-3 gap-3">
            <MiniStat value={gate.in_school} label="in school" tone="brand" icon={<StudentsIcon />} href="/today?tab=in" />
            <MiniStat value={gate.late} label="late" tone="gold" icon={<ClockIcon />} href="/today?tab=in" />
            <MiniStat value={gate.not_arrived} label="not in yet" tone="red" icon={<GateIcon />} href="/today?tab=absent" />
          </div>
        </>
      )}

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

  if (classes.length === 0) {
    return (
      <div className={cardClass}>
        <EmptyState title="No class yet" icon={<ClassesIcon />}>
          Your school admin chooses class teachers on the Classes page.
        </EmptyState>
      </div>
    );
  }
  return (
    <>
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
      <SectionTitle>Your class</SectionTitle>
      <RowList>
        <Row href="/my-class" lead={<IconTile tone="brand"><StudentsIcon /></IconTile>} title="See the class list" detail="Names and photos" />
      </RowList>
    </>
  );
}

// ---------- Parents and students ----------

const TONES: Tone[] = ["brand", "gold", "blue", "red"];

async function FamilyHome({ supabase, me }: { supabase: Client; me: Me }) {
  // A parent sees their own children; a student sees themselves (names and classes only for now).
  const { data } = await supabase.rpc("my_family");
  const family = (data as { student_id: string; full_name: string; class_label: string | null }[] | null) ?? [];
  const parent = me.role === "parent";

  if (family.length === 0) {
    return (
      <div className={cardClass}>
        <EmptyState title="Nothing here yet" icon={<StudentsIcon />}>
          {parent ? "No children are linked to your account yet. Please contact the school office." : "Your record isn't ready yet. Please ask the school office."}
        </EmptyState>
      </div>
    );
  }
  return (
    <>
      <SectionTitle>{parent ? "Your children" : "Your class"}</SectionTitle>
      <ul className="grid gap-3 sm:grid-cols-2">
        {family.map((c, i) => (
          <li key={c.student_id} className={`${cardClass} flex items-center gap-4`}>
            <span className={`grid h-16 w-16 shrink-0 place-items-center rounded-[20px] font-display text-[20px] ${toneClass(TONES[i % TONES.length])}`} aria-hidden>
              {initials(c.full_name)}
            </span>
            <span className="min-w-0">
              <span className="block text-heading font-bold [overflow-wrap:anywhere]">{c.full_name}</span>
              <span className="block text-body text-ink-muted">{c.class_label ?? "Class not set yet"}</span>
            </span>
          </li>
        ))}
      </ul>
      {parent && (
        <div className={`${cardClass} mt-4 flex items-center gap-3.5`}>
          <IconTile tone="gold">
            <ShieldIcon />
          </IconTile>
          <p className="text-body">Soon you&apos;ll see here when each child arrives at school and when they leave.</p>
        </div>
      )}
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
