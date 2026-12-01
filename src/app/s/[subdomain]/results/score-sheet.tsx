"use client";

import { useEffect, useState, useTransition } from "react";
import { errorClass, primaryButtonClass } from "@/components/ui";
import { bandFor, type Band } from "@/lib/grading";
import { saveScores, type ScoreInput } from "./actions";

// The score sheet (step 8, redesigned 27 November 2026 at the owner's request): a progress bar
// that says how many pupils are done, a clear status on every pupil, and one big Save button
// that stays at the bottom of the screen and says how many changes are waiting.

type Pupil = { id: string; name: string; ca: number | null; exam: number | null };
type Values = Record<string, { ca: string; exam: string }>;

const asText = (n: number | null) => (n === null ? "" : String(Number(n)));
const num = (v: string) => (v.trim() === "" ? null : Number(v.replace(",", ".")));

const boxClass =
  "block h-14 w-full min-w-0 rounded-[14px] border-2 bg-surface px-2 text-center text-[20px] font-bold tabular-nums text-ink hover:border-ink focus:border-ink disabled:bg-surface-sunk disabled:text-ink-muted";

export function ScoreSheet({
  term,
  subject,
  klass,
  pupils,
  caMax,
  examMax,
  bands,
  locked,
}: {
  term: string;
  subject: string;
  klass: string;
  pupils: Pupil[];
  caMax: number;
  examMax: number;
  bands: Band[];
  locked: boolean;
}) {
  const start: Values = Object.fromEntries(pupils.map((p) => [p.id, { ca: asText(p.ca), exam: asText(p.exam) }]));
  const [values, setValues] = useState<Values>(start);
  const [saved, setSaved] = useState<Values>(start);
  const [failed, setFailed] = useState<Record<string, string>>({});
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, startSaving] = useTransition();

  const problem = (id: string) => {
    const v = values[id];
    const ca = num(v.ca);
    const exam = num(v.exam);
    if ((v.ca && Number.isNaN(ca)) || (v.exam && Number.isNaN(exam))) return "Use numbers only, for example 32 or 32.5.";
    if ((ca ?? 0) > caMax || (ca ?? 0) < 0) return `CA must be 0 to ${caMax}.`;
    if ((exam ?? 0) > examMax || (exam ?? 0) < 0) return `The exam must be 0 to ${examMax}.`;
    return failed[id] ?? null;
  };
  const changedIds = pupils.map((p) => p.id).filter((id) => values[id].ca !== saved[id].ca || values[id].exam !== saved[id].exam);
  const doneIds = pupils.map((p) => p.id).filter((id) => saved[id].ca !== "" && saved[id].exam !== "");
  const allDone = pupils.length > 0 && doneIds.length === pupils.length && changedIds.length === 0;
  const hasProblems = changedIds.some((id) => problem(id) && !failed[id]);

  // Warn before leaving the page with scores not saved.
  useEffect(() => {
    if (!changedIds.length) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [changedIds.length]);

  function save() {
    const rows: ScoreInput[] = changedIds.map((id) => ({ student: id, ca: values[id].ca, exam: values[id].exam }));
    if (!rows.length) return;
    setMessage(null);
    startSaving(async () => {
      const result = await saveScores(term, subject, klass, rows);
      const bad = result.failed ?? {};
      setFailed(bad);
      setSaved((s) => {
        const next = { ...s };
        for (const r of rows) if (!bad[r.student]) next[r.student] = { ca: r.ca, exam: r.exam };
        return next;
      });
      setMessage(result.error ? { ok: false, text: result.error } : { ok: true, text: `Saved ${rows.length} ${rows.length === 1 ? "pupil" : "pupils"}.` });
    });
  }

  function set(id: string, key: "ca" | "exam", v: string) {
    setValues((s) => ({ ...s, [id]: { ...s[id], [key]: v } }));
    setFailed((f) => {
      if (!f[id]) return f;
      const next = { ...f };
      delete next[id];
      return next;
    });
    setMessage(null);
  }

  const pct = pupils.length ? Math.round((doneIds.length / pupils.length) * 100) : 0;

  return (
    <div className="grid gap-3">
      {/* How far along: "3 of 5 pupils done", green when everyone is in. */}
      <section aria-label="Progress" className={`rounded-[24px] p-4 shadow-panel ${allDone ? "bg-fill-green" : "bg-surface"}`}>
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <p className="font-display text-[22px] font-extrabold leading-tight">
            {allDone ? "All done" : `${doneIds.length} of ${pupils.length} pupils done`}
          </p>
          <p className="text-caption font-bold text-ink">{allDone ? "Every pupil has both scores, saved." : "Done means CA and exam are both saved."}</p>
        </div>
        <div className="mt-3 h-3 overflow-hidden rounded-full bg-white/80 ring-1 ring-line" role="progressbar" aria-label="Pupils done" aria-valuemin={0} aria-valuemax={pupils.length} aria-valuenow={doneIds.length}>
          <div className="h-full rounded-full bg-brand transition-[width] duration-500" style={{ width: `${pct}%` }} />
        </div>
      </section>

      <section aria-label="Score sheet" className="rounded-[28px] bg-surface p-1.5 shadow-panel">
        <ul>
          {pupils.map((p) => {
            const v = values[p.id];
            const ca = num(v.ca);
            const exam = num(v.exam);
            const total = ca === null && exam === null ? null : (ca ?? 0) + (exam ?? 0);
            // A grade only once both scores are in: a CA alone would always look like a fail.
            const band = total === null || Number.isNaN(total) || ca === null || exam === null ? undefined : bandFor(bands, total);
            const why = problem(p.id);
            const changed = changedIds.includes(p.id);
            const done = !changed && saved[p.id].ca !== "" && saved[p.id].exam !== "";
            const status = why
              ? { tone: "bg-danger-tint text-danger-ink", text: "Check this" }
              : changed
                ? { tone: "bg-fill-gold text-ink", text: "Not saved yet" }
                : done
                  ? { tone: "bg-success-tint text-success-ink", text: "Done ✓" }
                  : saved[p.id].ca === "" && saved[p.id].exam === ""
                    ? { tone: "bg-surface-sunk text-ink-muted", text: "Not started" }
                    : { tone: "bg-surface-sunk text-ink", text: saved[p.id].exam === "" ? "Needs exam" : "Needs CA" };
            return (
              <li key={p.id} className="border-t border-line px-3 py-4 first:border-0">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="min-w-0 font-bold leading-snug [overflow-wrap:anywhere]">{p.name}</span>
                  <span className={`shrink-0 rounded-full px-3 py-1 text-caption font-bold ${status.tone}`}>{status.text}</span>
                </div>
                <div className="mt-3 grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_5rem] items-end gap-2 sm:grid-cols-[8rem_8rem_6rem]">
                  <label className="block text-caption font-bold text-ink-muted">
                    CA /{caMax}
                    <input
                      aria-label={`${p.name}: CA out of ${caMax}`}
                      inputMode="decimal"
                      autoComplete="off"
                      disabled={locked}
                      value={v.ca}
                      onChange={(e) => set(p.id, "ca", e.target.value)}
                      className={`${boxClass} mt-1 ${why ? "border-danger" : "border-line-strong"}`}
                    />
                  </label>
                  <label className="block text-caption font-bold text-ink-muted">
                    Exam /{examMax}
                    <input
                      aria-label={`${p.name}: exam out of ${examMax}`}
                      inputMode="decimal"
                      autoComplete="off"
                      disabled={locked}
                      value={v.exam}
                      onChange={(e) => set(p.id, "exam", e.target.value)}
                      className={`${boxClass} mt-1 ${why ? "border-danger" : "border-line-strong"}`}
                    />
                  </label>
                  <div className="grid h-14 place-items-center rounded-[14px] bg-surface-sunk text-center leading-tight" aria-live="polite">
                    <span>
                      <b className="block text-[20px] tabular-nums">{total === null || Number.isNaN(total) ? "–" : Number(total.toFixed(1))}</b>
                      <span className="text-caption font-bold text-ink-muted">{band?.grade ?? (total === null || Number.isNaN(total) ? "Total" : "So far")}</span>
                    </span>
                  </div>
                </div>
                {why && <p className={`${errorClass} mt-2`}>{why}</p>}
              </li>
            );
          })}
        </ul>
      </section>

      {/* The Save button stays in view at the bottom of the screen (above the phone's menu bar). */}
      {!locked && (
        <div className="sticky bottom-[calc(104px+env(safe-area-inset-bottom))] z-30 lg:bottom-4">
          <div className="grid gap-2 rounded-[24px] bg-surface p-3 shadow-lift ring-1 ring-line sm:flex sm:items-center sm:justify-between">
            <p className="px-1 text-body font-bold" aria-live="polite">
              {pending
                ? "Saving…"
                : changedIds.length
                  ? `${changedIds.length} ${changedIds.length === 1 ? "pupil" : "pupils"} not saved yet`
                  : message?.ok
                    ? `${message.text} All saved ✓`
                    : allDone
                      ? "All saved ✓"
                      : "Type scores above, then tap Save"}
            </p>
            <button type="button" onClick={save} disabled={pending || changedIds.length === 0 || hasProblems} className={`${primaryButtonClass} sm:w-auto sm:px-8`}>
              {pending ? "Saving…" : changedIds.length ? `Save ${changedIds.length} ${changedIds.length === 1 ? "pupil" : "pupils"}` : "Save scores"}
            </button>
          </div>
          {message && !message.ok && (
            <p role="alert" className={`${errorClass} px-2`}>
              {message.text}
            </p>
          )}
          {hasProblems && <p className="mt-1 px-2 text-caption font-bold text-danger-ink">Fix the scores marked in red, then save.</p>}
        </div>
      )}
    </div>
  );
}
