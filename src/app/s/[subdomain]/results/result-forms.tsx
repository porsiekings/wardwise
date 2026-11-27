"use client";

import { useActionState, useRef, useState } from "react";
import { Field } from "@/components/field";
import { chipButtonClass, errorClass, inputClass, primaryButtonClass } from "@/components/ui";
import { useGoTo } from "@/components/use-go-to";
import { bandFor, type Band } from "@/lib/grading";
import { saveGrading, saveNote, saveScore, type ResultState } from "./actions";

// Forms for academics and results (step 8).

const boxClass =
  "block h-12 w-full min-w-0 rounded-[12px] border-2 border-line-strong bg-surface px-2 text-center text-[18px] font-bold tabular-nums text-ink hover:border-ink focus:border-ink disabled:bg-surface-sunk disabled:text-ink-muted";

/**
 * One pupil's row on the score sheet: CA and exam boxes, with the total and grade shown at once.
 * Leaving the pupil's row saves it, so a teacher can go down the list without pressing anything.
 */
export function ScoreRow({
  term,
  subject,
  klass,
  student,
  name,
  ca,
  exam,
  caMax,
  examMax,
  bands,
  locked,
}: {
  term: string;
  subject: string;
  klass: string;
  student: string;
  name: string;
  ca: number | null;
  exam: number | null;
  caMax: number;
  examMax: number;
  bands: Band[];
  locked: boolean;
}) {
  const [state, action, pending] = useActionState<ResultState, FormData>(saveScore.bind(null, term, subject, klass, student), {});
  const form = useRef<HTMLFormElement>(null);
  const [values, setValues] = useState({ ca: ca === null ? "" : String(ca), exam: exam === null ? "" : String(exam) });
  const [savedValues, setSavedValues] = useState(values);
  const num = (v: string) => (v.trim() === "" ? null : Number(v.replace(",", ".")));
  const caN = num(values.ca);
  const examN = num(values.exam);
  const total = caN === null && examN === null ? null : (caN ?? 0) + (examN ?? 0);
  const band = total === null || Number.isNaN(total) ? undefined : bandFor(bands, total);
  const tooHigh = (caN ?? 0) > caMax || (examN ?? 0) > examMax;
  const changed = values.ca !== savedValues.ca || values.exam !== savedValues.exam;

  function saveIfChanged() {
    if (locked || tooHigh || !(changed || state.error)) return;
    setSavedValues(values);
    form.current?.requestSubmit();
  }

  const id = `s-${student}`;
  return (
    <li className="border-t border-line px-3 py-3 first:border-0">
      {/* Phones: the name on its own line, then CA, exam and total. Wider: one line. */}
      <form
        ref={form}
        action={action}
        // Save once, when focus leaves this pupil's row (not when moving from CA to Exam), so both
        // scores go together and a second save can't overtake the first.
        onBlur={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget as Node | null)) saveIfChanged();
        }}
        className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_4rem] items-center gap-2 sm:grid-cols-[minmax(0,1fr)_6rem_6rem_6rem]"
      >
        <span id={`${id}-name`} className="col-span-3 min-w-0 font-bold leading-snug [overflow-wrap:anywhere] sm:col-span-1">
          {name}
        </span>
        <input
          name="ca"
          aria-label={`${name}: CA out of ${caMax}`}
          inputMode="decimal"
          autoComplete="off"
          disabled={locked}
          value={values.ca}
          onChange={(e) => setValues((v) => ({ ...v, ca: e.target.value }))}
          className={boxClass}
        />
        <input
          name="exam"
          aria-label={`${name}: exam out of ${examMax}`}
          inputMode="decimal"
          autoComplete="off"
          disabled={locked}
          value={values.exam}
          onChange={(e) => setValues((v) => ({ ...v, exam: e.target.value }))}
          className={boxClass}
        />
        <span className="text-center leading-tight" aria-live="polite">
          <b className="block text-[18px] tabular-nums">{total === null || Number.isNaN(total) ? "–" : Number(total.toFixed(1))}</b>
          <span className="text-caption font-bold text-ink-muted">{band?.grade ?? ""}</span>
        </span>
      </form>
      <p className="mt-1 min-h-5 text-caption" aria-live="polite">
        {tooHigh ? (
          <span className={errorClass}>{`CA is out of ${caMax} and the exam out of ${examMax}.`}</span>
        ) : state.error && !pending ? (
          <span className={errorClass}>
            {state.error}{" "}
            <button type="button" onClick={saveIfChanged} className="font-bold text-brand underline">
              Try again
            </button>
          </span>
        ) : pending ? (
          <span className="text-ink-muted">Saving…</span>
        ) : changed ? (
          <button type="button" onClick={saveIfChanged} className="font-bold text-brand underline">
            Save {name.split(" ")[0]}&apos;s scores
          </button>
        ) : state.saved ? (
          <span className="font-bold text-success-ink">Saved</span>
        ) : null}
      </p>
    </li>
  );
}

/** A comment or recommendation, with Wardwise's suggestion ready to use or change. */
export function NoteForm({
  term,
  student,
  which,
  label,
  value,
  suggestion,
  max,
}: {
  term: string;
  student: string;
  which: "teacher" | "recommendation" | "principal";
  label: string;
  value: string | null;
  suggestion: string;
  max: number;
}) {
  const [state, action, pending] = useActionState<ResultState, FormData>(saveNote.bind(null, term, student, which), {});
  const [text, setText] = useState(value ?? "");
  const id = `${which}-${student}`;
  return (
    <form action={action} className="grid gap-2">
      <label htmlFor={id} className="text-body font-bold">
        {label}
      </label>
      <textarea id={id} name="text" rows={2} maxLength={max} value={text} onChange={(e) => setText(e.target.value)} className={`${inputClass} min-h-[72px] py-3`} />
      <div className="flex flex-wrap items-center gap-2">
        {suggestion && text !== suggestion && (
          <button type="button" onClick={() => setText(suggestion)} className={chipButtonClass}>
            Use the suggestion
          </button>
        )}
        <button type="submit" disabled={pending} className={`${primaryButtonClass} sm:w-auto`}>
          {pending ? "Saving…" : "Save"}
        </button>
        {state.saved && !pending && <span className="text-caption font-bold text-success-ink">Saved</span>}
      </div>
      {suggestion && text !== suggestion && <p className="text-caption text-ink-muted">Suggested from the scores: &ldquo;{suggestion}&rdquo;</p>}
      {state.error && (
        <p role="alert" className={errorClass}>
          {state.error}
        </p>
      )}
    </form>
  );
}

/** Settings → Grading: the CA and exam split, the grade bands and two choices. */
export function GradingForm({ ca, bands, showPosition, showCaEarly }: { ca: number; bands: Band[]; showPosition: boolean; showCaEarly: boolean }) {
  const [state, action, pending] = useActionState<ResultState, FormData>(saveGrading, {});
  useGoTo(state);
  return (
    <form action={action} className="grid gap-5">
      <Field label="CA (continuous assessment) out of" hint="The exam is the rest of 100." error={state.fields?.ca}>
        <input name="ca" inputMode="numeric" defaultValue={ca} maxLength={3} required className={`${inputClass} max-w-[8rem]`} />
      </Field>
      <fieldset>
        <legend className="text-body font-bold">Grades</legend>
        <p className="mt-1 text-caption text-ink-muted">The lowest total for each grade, and the remark shown beside it.</p>
        <ul className="mt-3 grid gap-2">
          {bands.map((b) => (
            <li key={b.grade} className="grid grid-cols-[3rem_5.5rem_minmax(0,1fr)] items-center gap-2">
              <b className="text-heading">{b.grade}</b>
              <input
                name={`min-${b.grade}`}
                aria-label={`${b.grade}: lowest total`}
                inputMode="numeric"
                defaultValue={b.min}
                maxLength={3}
                className={`${inputClass} mt-0 text-center`}
              />
              <input name={`remark-${b.grade}`} aria-label={`${b.grade}: remark`} defaultValue={b.remark} maxLength={30} className={`${inputClass} mt-0`} />
            </li>
          ))}
        </ul>
        {state.fields?.bands && <p className={errorClass}>{state.fields.bands}</p>}
      </fieldset>
      <label className="flex min-h-12 items-center gap-3 font-bold">
        <input type="checkbox" name="position" defaultChecked={showPosition} className="h-6 w-6 accent-[var(--color-brand)]" />
        Show each pupil&apos;s position in class
      </label>
      <label className="flex min-h-12 items-center gap-3 font-bold">
        <input type="checkbox" name="early" defaultChecked={showCaEarly} className="h-6 w-6 accent-[var(--color-brand)]" />
        Let parents see CA scores during the term (exams only with the published result)
      </label>
      {state.error && (
        <p role="alert" className={errorClass}>
          {state.error}
        </p>
      )}
      <button type="submit" disabled={pending} className={`${primaryButtonClass} sm:w-auto`}>
        {pending ? "Saving…" : "Save grading"}
      </button>
    </form>
  );
}
