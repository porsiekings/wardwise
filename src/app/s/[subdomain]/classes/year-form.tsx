"use client";

import { useActionState } from "react";
import { Field } from "@/components/field";
import { errorClass, inputClass, primaryButtonClass } from "@/components/ui";
import { useGoTo } from "@/components/use-go-to";
import { saveSchoolYear, type RecordState } from "../students/actions";
import { FormProblem } from "../students/parts";

type Initial = {
  name: string;
  starts_on: string;
  ends_on: string;
  terms: { number: number; starts_on: string; ends_on: string }[];
};

const TERM_NAMES = ["First term", "Second term", "Third term"];

export function YearForm({ initial, yearId }: { initial: Initial; yearId?: string }) {
  const [state, action, pending] = useActionState<RecordState, FormData>(saveSchoolYear, {});
  useGoTo(state);
  const f = state.fields ?? {};
  const term = (n: number) => initial.terms.find((t) => t.number === n);

  return (
    <form action={action} className="mt-4 space-y-5" noValidate>
      {yearId && <input type="hidden" name="year_id" value={yearId} />}
      <FormProblem error={state.error} />
      <Field label="School year" hint="For example 2026/2027" error={f.name}>
        <input name="name" defaultValue={initial.name} required className={inputClass} />
      </Field>
      <div className="grid gap-5 sm:grid-cols-2">
        <Field label="First day" error={f.starts_on}>
          <input type="date" name="starts_on" defaultValue={initial.starts_on} required className={inputClass} />
        </Field>
        <Field label="Last day" error={f.ends_on}>
          <input type="date" name="ends_on" defaultValue={initial.ends_on} required className={inputClass} />
        </Field>
      </div>
      {[1, 2, 3].map((n) => (
        <fieldset key={n}>
          <legend className="text-body font-bold">
            {TERM_NAMES[n - 1]} <span className="font-normal text-ink-muted">(optional)</span>
          </legend>
          <div className="mt-1 grid gap-3 sm:grid-cols-2">
            <label className="block text-caption text-ink-muted">
              Starts
              <input type="date" name={`term${n}_start`} defaultValue={term(n)?.starts_on} className={inputClass} />
            </label>
            <label className="block text-caption text-ink-muted">
              Ends
              <input type="date" name={`term${n}_end`} defaultValue={term(n)?.ends_on} className={inputClass} />
            </label>
          </div>
          {f[`term${n}`] && <span className={errorClass}>{f[`term${n}`]}</span>}
        </fieldset>
      ))}
      <button type="submit" disabled={pending} className={`${primaryButtonClass} sm:w-auto`}>
        {pending ? "Saving…" : "Save school year"}
      </button>
    </form>
  );
}
