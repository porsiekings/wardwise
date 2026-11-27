"use client";

import { useActionState, useState } from "react";
import { Field } from "@/components/field";
import { chipButtonClass, errorClass, inputClass, primaryButtonClass } from "@/components/ui";
import { useGoTo } from "@/components/use-go-to";
import { type Band } from "@/lib/grading";
import { saveGrading, saveNote, type ResultState } from "./actions";

// Forms for academics and results (step 8).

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
