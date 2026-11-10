import Link from "next/link";
import { ActionButton } from "@/components/action-button";
import { Pill } from "@/components/app";
import { Sheet } from "@/components/app-client";
import { ChevronIcon } from "@/components/icons";
import { chipButtonClass, pressClass, secondaryButtonClass } from "@/components/ui";
import { dayText, rateText, STATUS_LABEL, type DayRow, type DayStatus, type SummaryRow } from "@/lib/attendance";
import { removeExcuse } from "../../reports/actions";
import { ExcuseForm } from "../../reports/calendar-forms";

// A student's attendance: a month of school weeks (Monday to Friday), coloured by each day's mark
// as worked out from the gate records, this term's totals, and excused absences.

const CELL: Record<DayStatus, string> = {
  present: "bg-brand-tint text-brand",
  late: "bg-gold-tint text-gold-ink",
  absent: "bg-red-tint text-red-ink",
  excused: "bg-blue-tint text-blue-ink",
};
const LETTER: Record<DayStatus, string> = { present: "✓", late: "L", absent: "A", excused: "E" };

const monthName = new Intl.DateTimeFormat("en-GB", { month: "long", year: "numeric", timeZone: "UTC" });
const iso = (d: Date) => d.toISOString().slice(0, 10);

export function AttendanceTab({
  studentId,
  month,
  today,
  days,
  holidays,
  term,
  termName,
  manager,
}: {
  studentId: string;
  month: string; // yyyy-mm
  today: string;
  days: DayRow[];
  holidays: { day: string; name: string }[];
  term: SummaryRow | null;
  termName: string | null;
  manager: boolean;
}) {
  const first = new Date(`${month}-01T12:00:00Z`);
  const prev = new Date(first);
  prev.setUTCMonth(prev.getUTCMonth() - 1);
  const next = new Date(first);
  next.setUTCMonth(next.getUTCMonth() + 1);
  const byDay = new Map(days.map((d) => [d.day, d]));
  const holiday = new Map(holidays.map((h) => [h.day, h.name]));

  // Weeks of the month, Monday to Friday.
  const cells: (string | null)[] = [];
  const start = new Date(first);
  start.setUTCDate(1 - ((first.getUTCDay() + 6) % 7));
  for (let d = new Date(start); d < next || (d.getUTCDay() + 6) % 7 !== 0; d.setUTCDate(d.getUTCDate() + 1)) {
    const dow = (d.getUTCDay() + 6) % 7;
    if (dow > 4) continue;
    cells.push(d.getUTCMonth() === first.getUTCMonth() ? iso(d) : null);
  }
  const excused = days.filter((d) => d.status === "excused");
  const monthHref = (m: Date) => `/students/${studentId}?tab=attendance&month=${iso(m).slice(0, 7)}`;
  const canGoNext = iso(next) <= today;

  return (
    <div className="space-y-5">
      {term && (
        <p className="rounded-[18px] bg-surface-sunk px-4 py-3">
          <b className="block">{termName ?? "This term"}</b>
          <span className="text-body">
            {term.present} of {term.school_days} school days attended ({rateText(term.rate)}) · {term.late} late · {term.absent} absent
            {term.excused ? ` · ${term.excused} excused` : ""}
          </span>
        </p>
      )}

      <section aria-labelledby="month-title">
        <div className="mb-2 flex items-center justify-between gap-2">
          <Link href={monthHref(prev)} aria-label="Previous month" className={`grid h-12 w-12 place-items-center rounded-full hover:bg-surface-sunk ${pressClass}`}>
            <ChevronIcon className="h-5 w-5 rotate-180" />
          </Link>
          <h3 id="month-title" className="font-bold">
            {monthName.format(first)}
          </h3>
          {canGoNext ? (
            <Link href={monthHref(next)} aria-label="Next month" className={`grid h-12 w-12 place-items-center rounded-full hover:bg-surface-sunk ${pressClass}`}>
              <ChevronIcon className="h-5 w-5" />
            </Link>
          ) : (
            <span className="h-12 w-12" aria-hidden />
          )}
        </div>
        <div className="grid grid-cols-5 gap-1.5 text-center text-caption font-bold text-ink-muted" aria-hidden>
          {["Mon", "Tue", "Wed", "Thu", "Fri"].map((d) => (
            <span key={d}>{d}</span>
          ))}
        </div>
        <ol className="mt-1.5 grid grid-cols-5 gap-1.5">
          {cells.map((day, i) => {
            if (!day) return <li key={`x${i}`} aria-hidden />;
            const row = byDay.get(day);
            const label = row
              ? `${dayText(day)}: ${STATUS_LABEL[row.status]}${row.excused_reason ? ` (${row.excused_reason})` : ""}`
              : holiday.has(day)
                ? `${dayText(day)}: ${holiday.get(day)}`
                : day > today
                  ? `${dayText(day)}: still to come`
                  : `${dayText(day)}: no school`;
            return (
              <li
                key={day}
                aria-label={label}
                title={label}
                className={`grid min-h-12 place-items-center rounded-[12px] py-1 ${row ? CELL[row.status] : "bg-surface-sunk text-ink-muted"}`}
              >
                <span className="text-caption">{Number(day.slice(8))}</span>
                <span aria-hidden className="text-[15px] font-bold leading-none">
                  {row ? LETTER[row.status] : holiday.has(day) ? "H" : ""}
                </span>
              </li>
            );
          })}
        </ol>
        <ul className="mt-3 flex flex-wrap gap-2" aria-label="Key">
          <li><Pill tone="brand">✓ Present</Pill></li>
          <li><Pill tone="gold">L Late</Pill></li>
          <li><Pill tone="red">A Absent</Pill></li>
          <li><Pill tone="blue">E Excused</Pill></li>
          <li><Pill tone="grey">H Holiday</Pill></li>
        </ul>
      </section>

      {manager && (
        <section className="border-t border-line pt-5">
          <h3 className="font-bold">Excused absences</h3>
          <p className="mb-3 mt-1 text-caption text-ink-muted">
            For example when a parent calls to say their child is sick. The reason shows in every report.
          </p>
          {excused.length > 0 && (
            <ul className="mb-3 space-y-2">
              {excused.map((d) => (
                <li key={d.day} className="flex flex-wrap items-center gap-3 rounded-[14px] bg-blue-tint px-3 py-2 text-blue-ink">
                  <span className="min-w-0 flex-1">
                    <b>{dayText(d.day)}</b>: {d.excused_reason}
                  </span>
                  <ActionButton
                    action={removeExcuse.bind(null, studentId, d.day)}
                    label="Remove"
                    pendingLabel="Removing…"
                    className={chipButtonClass}
                  />
                </li>
              ))}
            </ul>
          )}
          <Sheet label="Excuse an absence" title="Excuse an absence" description="School days only; weekends and holidays are skipped." triggerClass={secondaryButtonClass}>
            <ExcuseForm studentId={studentId} today={today} />
          </Sheet>
        </section>
      )}
    </div>
  );
}
