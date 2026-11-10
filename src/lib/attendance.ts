// Attendance reports (Stage 8): the words and tables shared by the Reports page, the Excel file
// and the PDF. The database works out every mark from the gate records; this only lays it out.

export type DayStatus = "present" | "late" | "absent" | "excused";

export type SummaryRow = {
  student_id: string;
  full_name: string;
  admission_no: string;
  class_label: string | null;
  school_days: number;
  present: number;
  late: number;
  absent: number;
  excused: number;
  left_early: number;
  manual: number;
  rate: number | null;
};

export type DayRow = {
  student_id: string;
  full_name: string;
  admission_no: string;
  class_label: string | null;
  day: string;
  status: DayStatus;
  first_in: string | null;
  last_out: string | null;
  left_early: boolean;
  manual: boolean;
  excused_reason: string | null;
};

export const STATUS_LABEL: Record<DayStatus, string> = {
  present: "Present",
  late: "Late",
  absent: "Absent",
  excused: "Excused",
};

/** "96.5%", or a dash when there were no school days. */
export const rateText = (rate: number | null | string) => (rate === null || rate === "" ? "–" : `${Number(rate).toFixed(1).replace(/\.0$/, "")}%`);

const longDay = new Intl.DateTimeFormat("en-GB", { weekday: "short", day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
const clock = new Intl.DateTimeFormat("en-GB", { timeZone: "Africa/Lagos", hour: "numeric", minute: "2-digit", hour12: true });

/** "2026-11-03" -> "Tue 3 Nov 2026". */
export const dayText = (iso: string) => longDay.format(new Date(`${iso}T12:00:00Z`)).replace(",", "");
/** A gate time as people in Lagos read it: "7:52 am". */
export const timeText = (iso: string | null) => (iso ? clock.format(new Date(iso)) : "");

export type Table = { headers: string[]; rows: string[][] };

/** One line per student: the class or school report. */
export function summaryTable(rows: SummaryRow[]): Table {
  return {
    headers: ["Student", "Admission no.", "Class", "School days", "Present", "Late", "Absent", "Excused", "Left early", "Attendance"],
    rows: rows.map((r) => [
      r.full_name,
      r.admission_no,
      r.class_label ?? "",
      String(r.school_days),
      String(r.present),
      String(r.late),
      String(r.absent),
      String(r.excused),
      String(r.left_early),
      rateText(r.rate),
    ]),
  };
}

/** One line per school day: one student's report. */
export function dayTable(rows: DayRow[]): Table {
  return {
    headers: ["Day", "Mark", "Arrived", "Left", "Notes"],
    rows: rows.map((r) => [
      dayText(r.day),
      STATUS_LABEL[r.status],
      timeText(r.first_in),
      timeText(r.last_out),
      [r.left_early ? "Left early" : null, r.manual ? "Manual entry" : null, r.excused_reason ? `Excused: ${r.excused_reason}` : null]
        .filter(Boolean)
        .join("; "),
    ]),
  };
}

/** Totals for a whole class or school, for the report's first line. */
export function totals(rows: SummaryRow[]) {
  const days = rows.reduce((n, r) => n + r.school_days, 0);
  const attended = rows.reduce((n, r) => n + r.present, 0);
  return {
    students: rows.length,
    late: rows.reduce((n, r) => n + r.late, 0),
    absent: rows.reduce((n, r) => n + r.absent, 0),
    rate: days ? Math.round((1000 * attended) / days) / 10 : null,
  };
}

/** Monday of the week, this month, this term or this year, as yyyy-mm-dd ranges. */
export function presetRange(
  preset: string,
  today: string,
  term: { starts_on: string; ends_on: string } | null,
  year: { starts_on: string; ends_on: string } | null,
): { from: string; to: string } {
  const d = new Date(`${today}T12:00:00Z`);
  const iso = (x: Date) => x.toISOString().slice(0, 10);
  if (preset === "month") return { from: `${today.slice(0, 8)}01`, to: today };
  if (preset === "term" && term) return { from: term.starts_on, to: today < term.ends_on ? today : term.ends_on };
  if (preset === "year" && year) return { from: year.starts_on, to: today < year.ends_on ? today : year.ends_on };
  if (preset === "today") return { from: today, to: today };
  const monday = new Date(d);
  monday.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
  return { from: iso(monday), to: today };
}
