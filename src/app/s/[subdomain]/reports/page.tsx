import Link from "next/link";
import { Suspense } from "react";
import { EmptyState, MiniStat, Pill, Row, RowList, SectionTitle, type Tone } from "@/components/app";
import { ChartIcon, ClockIcon, PrintIcon, StudentsIcon } from "@/components/icons";
import { Bone, Loading } from "@/components/skeleton";
import { cardClass, inputClass, pressClass, primaryButtonClass, secondaryButtonClass } from "@/components/ui";
import { dayText, rateText, STATUS_LABEL, timeText, totals, type DayStatus } from "@/lib/attendance";
import { classLabel } from "@/lib/students";
import { SchoolShell } from "../school-shell";
import { Avatar } from "../students/parts";
import { loadReport, PRESETS, readReport, reportHref, requireReportViewer } from "./report-query";

// Attendance reports (Stage 8, PRD 6.7): by class, date range and student, worked out from the
// gate records, with Excel and PDF downloads, repeat late-comers and absentees, and the weekly trend.
export default function ReportsPage(props: PageProps<"/s/[subdomain]/reports">) {
  return (
    <Suspense
      fallback={
        <Loading label="Loading the report">
          <div className="app-hero h-48" />
          <div className="mx-auto -mt-16 w-full max-w-5xl px-4 sm:px-6 lg:px-10">
            <Bone className="h-40 w-full rounded-[24px]" />
            <Bone className="mt-5 h-96 w-full rounded-[24px]" />
          </div>
        </Loading>
      }
    >
      <Reports params={props.params} searchParams={props.searchParams} />
    </Suspense>
  );
}

const MARK: Record<DayStatus, Tone> = { present: "brand", late: "gold", absent: "red", excused: "blue" };
const rateTone = (rate: number | null): Tone => (rate === null ? "grey" : rate >= 90 ? "brand" : rate >= 75 ? "gold" : "red");

async function Reports({
  params,
  searchParams,
}: {
  params: Promise<{ subdomain: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [{ subdomain }, raw] = await Promise.all([params, searchParams]);
  const { supabase, me, school, manager } = await requireReportViewer(subdomain);
  const q = await readReport(supabase, raw, manager, me.user_id);

  if (!q.hasClass) {
    return (
      <SchoolShell school={school} me={me} current="reports" title="Reports">
        <div className={cardClass}>
          <EmptyState title="No class yet" icon={<StudentsIcon />}>
            Reports show the classes you lead. Ask the school admin to make you a class teacher.
          </EmptyState>
        </div>
      </SchoolShell>
    );
  }

  const [report, { data: repeatRows }, { data: weekRows }] = await Promise.all([
    loadReport(supabase, q),
    supabase.rpc("attendance_repeat", { p_weeks: 4, p_min: 3, p_class_id: q.classId || null }),
    q.studentId ? Promise.resolve({ data: [] }) : supabase.rpc("attendance_weekly", { p_from: q.from, p_to: q.to, p_class_id: q.classId || null }),
  ]);
  const repeat = (repeatRows as { student_id: string; full_name: string; class_label: string | null; late: number; absent: number }[] | null) ?? [];
  const weeks = (weekRows as { week_start: string; attended: number; late: number }[] | null) ?? [];
  const t = totals(report.summary);
  const download = (format: string) => reportHref(q, { format }, "/reports/export");
  // The whole school is shown class by class (one line each); a class shows each student.
  const wholeSchool = report.kind === "group" && !q.classId;
  const byClass = wholeSchool
    ? q.classes
        .map((c) => {
          const label = classLabel(c.level, c.arm);
          const rows = report.summary.filter((r) => r.class_label === label);
          return { id: c.id, label, ...totals(rows) };
        })
        .filter((c) => c.students > 0)
    : [];
  const REPEAT_SHOWN = 10;

  return (
    <SchoolShell
      school={school}
      me={me}
      current="reports"
      wide
      title={report.title}
      subtitle={report.range}
      back={q.studentId ? { href: reportHref(q, { student: "" }), label: "Back to the class" } : undefined}
    >
      {/* What to show */}
      <form action="/reports" className={`${cardClass} space-y-4`} aria-label="Choose the report">
        <div className="flex flex-wrap gap-2" role="group" aria-label="Dates">
          {PRESETS.map((p) => (
            <Link
              key={p.value}
              href={reportHref(q, { range: p.value })}
              aria-current={q.preset === p.value ? "true" : undefined}
              className={`inline-flex min-h-12 items-center whitespace-nowrap rounded-full border-2 px-4 font-bold ${pressClass} ${
                q.preset === p.value ? "border-brand bg-brand text-on-brand" : "border-line-strong bg-surface text-ink"
              }`}
            >
              {p.label}
            </Link>
          ))}
        </div>
        <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_auto_auto] sm:items-end">
          {!q.studentId && (
            <div>
              <label htmlFor="report-class" className="block font-bold">
                Class
              </label>
              <select id="report-class" name="class" defaultValue={q.classId} className={inputClass}>
                {manager && <option value="">Whole school</option>}
                {q.classes.map((c) => (
                  <option key={c.id} value={c.id}>
                    {classLabel(c.level, c.arm)}
                  </option>
                ))}
              </select>
            </div>
          )}
          {q.studentId && <input type="hidden" name="student" value={q.studentId} />}
          <input type="hidden" name="range" value="custom" />
          <label className="block font-bold">
            From
            <input type="date" name="from" defaultValue={q.from} max={q.today} required className={inputClass} />
          </label>
          <label className="block font-bold">
            To
            <input type="date" name="to" defaultValue={q.to} max={q.today} required className={inputClass} />
          </label>
        </div>
        <div className="flex flex-wrap gap-3">
          <button type="submit" className={`${primaryButtonClass} sm:w-auto`}>
            Show the report
          </button>
          <a href={download("xlsx")} className={`${secondaryButtonClass} sm:w-auto`}>
            <PrintIcon className="h-5 w-5" />
            Excel
          </a>
          <a href={download("pdf")} className={`${secondaryButtonClass} sm:w-auto`}>
            <PrintIcon className="h-5 w-5" />
            PDF
          </a>
        </div>
      </form>

      {report.error ? (
        <p role="alert" className={`${cardClass} mt-5 font-bold text-danger-ink`}>
          {report.error.code === "42501" ? "You can see attendance for your own class only." : "The report couldn't be loaded. Try again."}
        </p>
      ) : report.kind === "student" ? (
        <>
          <SectionTitle>Day by day</SectionTitle>
          {report.days.length === 0 ? (
            <div className={cardClass}>
              <EmptyState title="No school days in these dates" icon={<ClockIcon />}>
                Weekends, holidays and days outside the terms aren&apos;t counted.
              </EmptyState>
            </div>
          ) : (
            <>
              {report.note && <p className="mb-3 px-1 font-bold">{report.note}</p>}
              <RowList>
                {report.days.map((d) => (
                  <Row
                    key={d.day}
                    title={dayText(d.day)}
                    detail={[
                      d.first_in ? `Arrived ${timeText(d.first_in)}` : null,
                      d.last_out ? `Left ${timeText(d.last_out)}` : null,
                      d.left_early ? "Left early" : null,
                      d.manual ? "Manual entry" : null,
                      d.excused_reason ? `Excused: ${d.excused_reason}` : null,
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                    trail={<Pill tone={MARK[d.status]}>{STATUS_LABEL[d.status]}</Pill>}
                  />
                ))}
              </RowList>
            </>
          )}
        </>
      ) : (
        <>
          <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
            <MiniStat value={t.students} label="students" tone="blue" icon={<StudentsIcon />} />
            <MiniStat value={Math.round(t.rate ?? 0)} label="% attendance" tone={rateTone(t.rate)} icon={<ChartIcon />} />
            <MiniStat value={t.late} label="late arrivals" tone="gold" icon={<ClockIcon />} />
            <MiniStat value={t.absent} label="absences" tone="red" icon={<StudentsIcon />} />
          </div>

          {weeks.length > 1 && (
            <>
              <SectionTitle>Week by week</SectionTitle>
              <ul className={`${cardClass} space-y-3`} aria-label="Attendance each week">
                {weeks.map((w) => (
                  <li key={w.week_start} className="grid grid-cols-[7.5rem_minmax(0,1fr)_4.5rem] items-center gap-3">
                    <span className="text-caption font-bold">Week of {dayText(w.week_start).replace(/ \d{4}$/, "")}</span>
                    <span className="relative h-4 overflow-hidden rounded-full bg-surface-sunk" aria-hidden>
                      <span className="absolute inset-y-0 left-0 rounded-full bg-brand" style={{ width: `${w.attended}%` }} />
                    </span>
                    <span className="text-right text-caption">
                      {rateText(w.attended)}
                      {Number(w.late) > 0 ? ` · ${rateText(w.late)} late` : ""}
                    </span>
                  </li>
                ))}
              </ul>
            </>
          )}

          <SectionTitle>{wholeSchool ? "Each class" : "Each student"}</SectionTitle>
          {wholeSchool && byClass.length > 0 ? (
            <RowList>
              {byClass.map((c) => (
                <Row
                  key={c.id}
                  href={reportHref(q, { class: c.id })}
                  title={c.label}
                  detail={`${c.students} students · ${c.late} late · ${c.absent} absent`}
                  trail={<Pill tone={rateTone(c.rate)}>{rateText(c.rate)}</Pill>}
                />
              ))}
            </RowList>
          ) : report.summary.length === 0 ? (
            <div className={cardClass}>
              <EmptyState title="Nothing to show" icon={<ChartIcon />}>
                No students, or no school days in these dates. Weekends, holidays and days outside the terms aren&apos;t counted.
              </EmptyState>
            </div>
          ) : (
            <RowList>
              {report.summary.map((s, i) => (
                <Row
                  key={s.student_id}
                  href={reportHref(q, { student: s.student_id })}
                  lead={<Avatar name={s.full_name} tone={i} />}
                  title={s.full_name}
                  detail={`${s.class_label ?? "No class"} · ${s.present} of ${s.school_days} days · ${s.late} late · ${s.absent} absent${
                    s.excused ? ` · ${s.excused} excused` : ""
                  }`}
                  trail={<Pill tone={rateTone(s.rate === null ? null : Number(s.rate))}>{rateText(s.rate)}</Pill>}
                />
              ))}
            </RowList>
          )}

          <SectionTitle>Late or absent 3 or more times in 4 weeks</SectionTitle>
          {repeat.length > REPEAT_SHOWN && (
            <p className="mb-2 px-1 text-caption text-ink-muted">
              The {REPEAT_SHOWN} most often late or absent of {repeat.length}. Choose a class to see all of its students.
            </p>
          )}
          {repeat.length === 0 ? (
            <p className={`${cardClass} text-body text-ink-muted`}>Nobody. Every student has been late or absent fewer than 3 times.</p>
          ) : (
            <RowList>
              {repeat.slice(0, REPEAT_SHOWN).map((r, i) => (
                <Row
                  key={r.student_id}
                  href={reportHref(q, { student: r.student_id })}
                  lead={<Avatar name={r.full_name} tone={i + 1} />}
                  title={r.full_name}
                  detail={r.class_label ?? "No class"}
                  trail={
                    <span className="flex shrink-0 flex-wrap justify-end gap-1.5">
                      {r.late >= 3 && <Pill tone="gold">{r.late} late</Pill>}
                      {r.absent >= 3 && <Pill tone="red">{r.absent} absent</Pill>}
                    </span>
                  }
                />
              ))}
            </RowList>
          )}
        </>
      )}
    </SchoolShell>
  );
}
