import "server-only";
import { redirect } from "next/navigation";
import { dayText, presetRange, summaryTable, dayTable, totals, rateText, type DayRow, type SummaryRow, type Table } from "@/lib/attendance";
import { isPeopleManager } from "@/lib/roles";
import { classLabel, type ClassRow } from "@/lib/students";
import { requireMember, schoolOrNotFound } from "../member";

// What a report shows, read the same way by the Reports page and its Excel and PDF downloads.
// The database checks again who may see which class (teachers: their own only).

export const PRESETS = [
  { value: "week", label: "This week" },
  { value: "month", label: "This month" },
  { value: "term", label: "This term" },
  { value: "year", label: "This year" },
  { value: "custom", label: "Choose dates" },
] as const;

type Raw = Record<string, string | string[] | undefined>;
const one = (raw: Raw, key: string) => (typeof raw[key] === "string" ? (raw[key] as string) : "");
const isDate = (v: string) => /^\d{4}-\d{2}-\d{2}$/.test(v);
const isId = (v: string) => /^[0-9a-f-]{36}$/.test(v);

/** Today where the school is (Lagos), as yyyy-mm-dd. */
export const lagosToday = () => new Date().toLocaleDateString("en-CA", { timeZone: "Africa/Lagos" });

export async function requireReportViewer(subdomain: string) {
  const school = await schoolOrNotFound(subdomain);
  const { supabase, me } = await requireMember(subdomain);
  const manager = isPeopleManager(me.role);
  if (!manager && me.role !== "teacher") redirect("/home");
  return { supabase, me, school, manager };
}

type Client = Awaited<ReturnType<typeof requireReportViewer>>["supabase"];

export async function readReport(supabase: Client, raw: Raw, manager: boolean, userId: string) {
  const today = lagosToday();
  const { data: year } = await supabase.from("academic_year").select("id, name, starts_on, ends_on").eq("is_current", true).maybeSingle();
  const [{ data: classRows }, { data: termRows }] = await Promise.all([
    year
      ? supabase.from("class").select("id, level, arm, class_teacher_id, academic_year_id").eq("academic_year_id", year.id).order("level").order("arm")
      : Promise.resolve({ data: [] }),
    year ? supabase.from("term").select("number, starts_on, ends_on").eq("academic_year_id", year.id).order("number") : Promise.resolve({ data: [] }),
  ]);
  const allClasses = (classRows as ClassRow[] | null) ?? [];
  // Teachers choose only among the classes they lead.
  const classes = manager ? allClasses : allClasses.filter((c) => c.class_teacher_id === userId);
  const terms = (termRows as { number: number; starts_on: string; ends_on: string }[] | null) ?? [];
  const term = terms.find((t) => t.starts_on <= today && today <= t.ends_on) ?? terms.filter((t) => t.starts_on <= today).at(-1) ?? null;

  const preset = PRESETS.some((p) => p.value === one(raw, "range")) ? one(raw, "range") : "week";
  let { from, to } = presetRange(preset, today, term, year as { starts_on: string; ends_on: string } | null);
  if (preset === "custom" && isDate(one(raw, "from")) && isDate(one(raw, "to"))) {
    from = one(raw, "from");
    to = one(raw, "to");
  }
  if (to < from) [from, to] = [to, from];
  const wantedClass = one(raw, "class");
  const classId = classes.some((c) => c.id === wantedClass) ? wantedClass : manager ? "" : (classes[0]?.id ?? "");
  const studentId = isId(one(raw, "student")) ? one(raw, "student") : "";
  const chosenClass = classes.find((c) => c.id === classId);
  return { today, from, to, preset, classId, studentId, classes, chosenClass, hasClass: manager || classes.length > 0 };
}

export type ReportQuery = Awaited<ReturnType<typeof readReport>>;

/** The numbers for the chosen report, and the same thing as a table for the downloads. */
export async function loadReport(supabase: Client, q: ReportQuery) {
  const range = q.from === q.to ? dayText(q.from) : `${dayText(q.from)} to ${dayText(q.to)}`;
  if (q.studentId) {
    const { data, error } = await supabase.rpc("attendance_days", {
      p_from: q.from,
      p_to: q.to,
      p_class_id: null,
      p_student_id: q.studentId,
    });
    const days = (data as DayRow[] | null) ?? [];
    const name = days[0]?.full_name ?? "Student";
    const attended = days.filter((d) => d.status === "present" || d.status === "late").length;
    return {
      kind: "student" as const,
      error,
      days,
      summary: [] as SummaryRow[],
      table: dayTable(days) as Table,
      title: `${name} attendance`,
      range,
      note: days.length ? `${attended} of ${days.length} school days attended (${rateText(Math.round((1000 * attended) / days.length) / 10)})` : undefined,
    };
  }
  const { data, error } = await supabase.rpc("attendance_summary", {
    p_from: q.from,
    p_to: q.to,
    p_class_id: q.classId || null,
    p_student_id: null,
  });
  const summary = (data as SummaryRow[] | null) ?? [];
  const t = totals(summary);
  const who = q.chosenClass ? classLabel(q.chosenClass.level, q.chosenClass.arm) : "Whole school";
  return {
    kind: "group" as const,
    error,
    days: [] as DayRow[],
    summary,
    table: summaryTable(summary),
    title: `${who} attendance`,
    range,
    note: summary.length ? `${t.students} students · ${rateText(t.rate)} attendance · ${t.late} late · ${t.absent} absent` : undefined,
  };
}

/** The same report's address, with a change (for links and downloads). */
export function reportHref(q: ReportQuery, change: Record<string, string>, path = "/reports") {
  const p = new URLSearchParams();
  const v = { range: q.preset, from: q.from, to: q.to, class: q.classId, student: q.studentId, ...change };
  if (v.range) p.set("range", v.range);
  if (v.range === "custom") {
    p.set("from", v.from);
    p.set("to", v.to);
  }
  if (v.class) p.set("class", v.class);
  if (v.student) p.set("student", v.student);
  if (change.format) p.set("format", change.format);
  return `${path}?${p.toString()}`;
}
