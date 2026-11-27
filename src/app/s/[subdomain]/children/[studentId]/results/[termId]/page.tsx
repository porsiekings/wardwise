import { redirect } from "next/navigation";
import { Suspense } from "react";
import { MiniStat, SectionTitle } from "@/components/app";
import { CalendarIcon, ChartIcon, PrintIcon, StudentsIcon } from "@/components/icons";
import { Bone, Loading } from "@/components/skeleton";
import { cardClass, primaryButtonClass } from "@/components/ui";
import { dayText } from "@/lib/attendance";
import { ordinal, scoreText, termName } from "@/lib/grading";
import { isFamilyRole } from "@/lib/roles";
import { requireMember, schoolOrNotFound } from "../../../../member";
import { SchoolShell } from "../../../../school-shell";

// A term's result (step 8), as the report card shows it. Families see it only once the school has
// published it; the class teacher and the office see it any time (marked "Not published yet").
export default function ResultPage(props: PageProps<"/s/[subdomain]/children/[studentId]/results/[termId]">) {
  return (
    <Suspense
      fallback={
        <Loading label="Loading the result">
          <div className="app-hero h-48" />
          <div className="mx-auto -mt-16 w-full max-w-3xl px-4 sm:px-6 lg:px-10">
            <Bone className="h-96 w-full rounded-[28px]" />
          </div>
        </Loading>
      }
    >
      <Result params={props.params} />
    </Suspense>
  );
}

export type ResultSummary = {
  full_name: string;
  admission_no: string;
  class_label: string;
  term_number: number;
  year_name: string;
  subjects: number;
  total: number | null;
  average: number | null;
  place: number | null;
  out_of: number | null;
  school_days: number;
  present: number;
  teacher_comment: string | null;
  recommendation: string | null;
  principal_comment: string | null;
  next_term_starts: string | null;
  published_at: string | null;
  ca_max: number;
  exam_max: number;
  show_position: boolean;
};
export type ResultLine = { subject: string; ca: number | null; exam: number | null; total: number; grade: string; remark: string; place: number | null; out_of: number | null };

async function Result({ params }: { params: Promise<{ subdomain: string; studentId: string; termId: string }> }) {
  const { subdomain, studentId, termId } = await params;
  const uuid = /^[0-9a-f-]{36}$/;
  if (!uuid.test(studentId) || !uuid.test(termId)) redirect("/home");
  const school = await schoolOrNotFound(subdomain);
  const { supabase, me } = await requireMember(subdomain);
  const [{ data: sum, error }, { data: lineData }] = await Promise.all([
    supabase.rpc("child_result_summary", { p_student: studentId, p_term: termId }),
    supabase.rpc("child_result_lines", { p_student: studentId, p_term: termId }),
  ]);
  const r = (sum as ResultSummary[] | null)?.[0];
  if (error || !r) redirect(`/children/${studentId}`);
  const lines = (lineData as ResultLine[] | null) ?? [];
  const family = isFamilyRole(me.role);
  const first = r.full_name.split(" ")[0];
  const position = r.show_position && r.place ? `${ordinal(r.place)} of ${r.out_of}` : null;

  return (
    <SchoolShell
      school={school}
      me={me}
      current={family ? "home" : "results"}
      title={`${termName(r.term_number)} result`}
      subtitle={`${r.full_name} · ${r.class_label} · ${r.year_name}`}
      back={{ href: `/children/${studentId}`, label: family ? `Back to ${first}'s academics` : "Back" }}
      actions={
        <a href={`/children/${studentId}/results/${termId}/pdf`} className="inline-flex min-h-12 items-center gap-2 rounded-[16px] bg-white px-3.5 font-bold text-ink shadow-[0_8px_18px_-10px_rgb(0_0_0/0.5)] hover:bg-[#eef1f4]">
          <PrintIcon className="h-5 w-5" />
          PDF
        </a>
      }
    >
      {!r.published_at && (
        <p className={`${cardClass} mb-3 text-body font-bold`}>Not published yet: only staff can see this result.</p>
      )}
      <div className="grid grid-cols-3 gap-3">
        <MiniStat value={r.average === null ? 0 : Math.round(Number(r.average))} label={r.average === null ? "no scores" : "average %"} tone="brand" icon={<ChartIcon />} />
        {position ? (
          <div className="block rounded-[24px] bg-fill-gold p-4 shadow-panel">
            <span className="grid h-10 w-10 place-items-center rounded-[13px] bg-white/70 text-ink">
              <StudentsIcon />
            </span>
            <b className="mt-3 block font-display text-[30px] font-extrabold leading-none sm:text-[34px]">{ordinal(r.place!)}</b>
            <span className="mt-1.5 block text-caption font-bold leading-snug text-ink">of {r.out_of} in class</span>
          </div>
        ) : (
          <MiniStat value={r.subjects} label="subjects" tone="gold" icon={<StudentsIcon />} />
        )}
        <MiniStat value={r.present} label={`of ${r.school_days} days present`} tone="blue" icon={<CalendarIcon />} />
      </div>

      <SectionTitle>Subjects</SectionTitle>
      {/* Phones: one card per subject. Wider screens: the familiar table. */}
      <ul className="grid gap-2 sm:hidden">
        {lines.map((l) => (
          <li key={l.subject} className={`${cardClass} p-4`}>
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <b className="block [overflow-wrap:anywhere]">{l.subject}</b>
                <span className="text-caption text-ink-muted">
                  CA {scoreText(l.ca)} · Exam {scoreText(l.exam)}
                  {r.show_position && l.place ? ` · ${ordinal(l.place)} of ${l.out_of}` : ""}
                </span>
              </div>
              <div className="shrink-0 text-right">
                <b className="block font-display text-[24px] font-extrabold leading-none">{scoreText(l.total)}</b>
                <span className="text-caption font-bold">
                  {l.grade} <span className="font-normal text-ink-muted">{l.remark}</span>
                </span>
              </div>
            </div>
          </li>
        ))}
      </ul>
      <div className={`${cardClass} hidden overflow-x-auto p-0 sm:block`}>
        <table className="w-full border-collapse text-left">
          <caption className="sr-only">Scores by subject</caption>
          <thead>
            <tr className="border-b border-line text-caption text-ink-muted">
              <th scope="col" className="px-5 py-3 font-bold">Subject</th>
              <th scope="col" className="px-3 py-3 text-center font-bold">CA /{r.ca_max}</th>
              <th scope="col" className="px-3 py-3 text-center font-bold">Exam /{r.exam_max}</th>
              <th scope="col" className="px-3 py-3 text-center font-bold">Total</th>
              <th scope="col" className="px-3 py-3 text-center font-bold">Grade</th>
              <th scope="col" className="px-3 py-3 font-bold">Remark</th>
              {r.show_position && <th scope="col" className="px-5 py-3 text-right font-bold">Position</th>}
            </tr>
          </thead>
          <tbody className="tabular-nums">
            {lines.map((l) => (
              <tr key={l.subject} className="border-b border-line last:border-0">
                <th scope="row" className="px-5 py-3 font-bold">{l.subject}</th>
                <td className="px-3 py-3 text-center">{scoreText(l.ca)}</td>
                <td className="px-3 py-3 text-center">{scoreText(l.exam)}</td>
                <td className="px-3 py-3 text-center font-bold">{scoreText(l.total)}</td>
                <td className="px-3 py-3 text-center font-bold">{l.grade}</td>
                <td className="whitespace-nowrap px-3 py-3">{l.remark}</td>
                {r.show_position && <td className="whitespace-nowrap px-5 py-3 text-right">{l.place ? `${ordinal(l.place)} of ${l.out_of}` : ""}</td>}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <SectionTitle>Comments</SectionTitle>
      <dl className={`${cardClass} grid gap-4`}>
        <div>
          <dt className="text-caption font-bold text-ink-muted">Class teacher</dt>
          <dd className="mt-0.5 text-body">{r.teacher_comment ?? "No comment."}</dd>
        </div>
        <div>
          <dt className="text-caption font-bold text-ink-muted">Recommendation</dt>
          <dd className="mt-0.5 text-body font-bold">{r.recommendation ?? "None."}</dd>
        </div>
        <div>
          <dt className="text-caption font-bold text-ink-muted">Principal</dt>
          <dd className="mt-0.5 text-body">{r.principal_comment ?? "No comment."}</dd>
        </div>
        {r.next_term_starts && (
          <div>
            <dt className="text-caption font-bold text-ink-muted">Next term begins</dt>
            <dd className="mt-0.5 text-body font-bold">{dayText(r.next_term_starts)}</dd>
          </div>
        )}
      </dl>

      <a href={`/children/${studentId}/results/${termId}/pdf`} className={`${primaryButtonClass} mt-6 sm:w-auto`}>
        <PrintIcon className="h-5 w-5" />
        Download the result (PDF)
      </a>
    </SchoolShell>
  );
}
