"use client";

import { useEffect, useRef, useState } from "react";
import { choiceClass, inputClass, pressClass } from "@/components/ui";
import { initials } from "@/lib/students";
import { findStudents, type Found } from "./actions";

// Search and manual entry at the gate (FR-5.7). Loaded only when the officer taps Search,
// so the gate screen itself opens faster on slow phones.

const bigButton = `inline-flex min-h-16 min-w-0 items-center justify-center gap-2 rounded-[20px] px-3 text-[18px] font-bold ${pressClass}`;

const REASONS = [
  { value: "forgot_card", label: "Forgot card" },
  { value: "damaged_card", label: "Damaged card" },
  { value: "other", label: "Other" },
] as const;

export function ManualSearch({
  open,
  onClose,
  onRecord,
}: {
  open: boolean;
  onClose: () => void;
  onRecord: (studentId: string, reason: string, note: string) => Promise<void>;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [query, setQuery] = useState("");
  const [found, setFound] = useState<Found[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [chosen, setChosen] = useState<Found | null>(null);
  const [reason, setReason] = useState("");
  const [note, setNote] = useState("");
  const [problem, setProblem] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);

  useEffect(() => {
    if (query.trim().length < 2) return;
    const t = setTimeout(async () => {
      try {
        const rows = await findStudents(query);
        setFailed(rows === null);
        setFound(rows ?? []);
      } catch {
        setFailed(true);
      }
    }, 250);
    return () => clearTimeout(t);
  }, [query]);

  function reset() {
    setQuery("");
    setFound(null);
    setChosen(null);
    setReason("");
    setNote("");
    setProblem("");
  }

  async function record() {
    if (!chosen) return;
    if (!reason) return setProblem("Choose why this is a manual entry.");
    if (reason === "other" && note.trim().length < 3) return setProblem("Say briefly why.");
    setSaving(true);
    await onRecord(chosen.student_id, reason, note);
    setSaving(false);
    reset();
    onClose();
  }

  const action = chosen?.today === "in" ? "Check out by hand" : "Check in by hand";

  return (
    <dialog
      ref={ref}
      aria-labelledby="manual-title"
      className="app-sheet"
      onClose={() => {
        reset();
        onClose();
      }}
      onClick={(e) => e.target === e.currentTarget && e.currentTarget.close()}
    >
      <div className="flex items-start justify-between gap-3">
        <h2 id="manual-title" className="text-[21px] font-bold">
          {chosen ? action : "Find a student"}
        </h2>
        <button
          type="button"
          onClick={() => ref.current?.close()}
          aria-label="Close"
          className="-mr-2 -mt-2 grid h-12 w-12 shrink-0 place-items-center rounded-full text-ink-muted hover:bg-surface-sunk"
        >
          <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth={2.2} aria-hidden>
            <path d="M6 6l12 12M18 6L6 18" />
          </svg>
        </button>
      </div>

      {!chosen ? (
        <div className="mt-3">
          <label className="block">
            <span className="mb-1 block font-bold">Name or admission number</span>
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              autoComplete="off"
              className={inputClass}
              autoFocus
            />
          </label>
          <div aria-live="polite" className="mt-3">
            {failed && <p className="font-bold text-danger-ink">Search didn&apos;t work. Check the internet connection.</p>}
            {query.trim().length >= 2 && found?.length === 0 && !failed && (
              <p className="text-ink-muted">No student at school matches &ldquo;{query.trim()}&rdquo;.</p>
            )}
            {query.trim().length >= 2 && !!found?.length && (
              <ul className="divide-y divide-line">
                {found.map((f) => (
                  <li key={f.student_id}>
                    <button
                      type="button"
                      onClick={() => setChosen(f)}
                      className={`flex min-h-16 w-full items-center gap-3 rounded-[16px] px-2 py-2 text-left hover:bg-surface-sunk ${pressClass}`}
                    >
                      <span aria-hidden className="grid h-12 w-12 shrink-0 place-items-center rounded-[14px] bg-brand-tint font-display text-brand">
                        {initials(f.full_name)}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block font-bold">{f.full_name}</span>
                        <span className="block text-caption text-ink-muted">
                          {[f.class_label, f.today === "in" ? "In school" : f.today === "out" ? "Gone home" : "Not in yet"].filter(Boolean).join(" · ")}
                        </span>
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      ) : (
        <div className="mt-3 space-y-4">
          <p className="rounded-[16px] bg-surface-sunk px-4 py-3">
            <b className="block">{chosen.full_name}</b>
            <span className="text-caption text-ink-muted">{chosen.class_label}</span>
          </p>
          <fieldset>
            <legend className="mb-2 font-bold">Why is this a manual entry?</legend>
            <div className="grid gap-2.5 sm:grid-cols-3">
              {REASONS.map((r) => (
                <label key={r.value} className={choiceClass}>
                  <input type="radio" name="reason" value={r.value} checked={reason === r.value} onChange={() => setReason(r.value)} className="h-5 w-5 accent-brand" />
                  <span className="font-bold">{r.label}</span>
                </label>
              ))}
            </div>
          </fieldset>
          {reason === "other" && (
            <label className="block">
              <span className="mb-1 block font-bold">What happened?</span>
              <input value={note} onChange={(e) => setNote(e.target.value)} maxLength={200} className={inputClass} />
            </label>
          )}
          <p className="text-caption text-ink-muted">This is saved with your name and appears in the audit log.</p>
          {problem && (
            <p role="alert" className="font-bold text-danger-ink">
              {problem}
            </p>
          )}
          <div className="grid grid-cols-[repeat(2,minmax(0,1fr))] gap-3">
            <button type="button" onClick={() => setChosen(null)} className={`${bigButton} bg-surface-sunk text-ink`}>
              Back
            </button>
            <button type="button" disabled={saving} onClick={record} className={`${bigButton} bg-brand text-on-brand`}>
              {saving ? "Saving…" : action}
            </button>
          </div>
        </div>
      )}
    </dialog>
  );
}
