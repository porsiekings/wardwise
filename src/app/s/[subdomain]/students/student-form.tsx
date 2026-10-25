"use client";

import { useActionState } from "react";
import { Field } from "@/components/field";
import { inputClass, primaryButtonClass } from "@/components/ui";
import { useGoTo } from "@/components/use-go-to";
import type { RecordState } from "./actions";
import { FormProblem } from "./parts";

export type StudentValues = {
  full_name: string;
  admission_no: string;
  class_id: string;
  gender: string;
  date_of_birth: string;
  admission_date: string;
};

/** Adding or editing a student (FR-3.1). */
export function StudentForm({
  action: save,
  initial,
  classes,
  submitLabel,
}: {
  action: (prev: RecordState, form: FormData) => Promise<RecordState>;
  initial: StudentValues;
  classes: { id: string; label: string }[];
  submitLabel: string;
}) {
  const [state, action, pending] = useActionState<RecordState, FormData>(save, {});
  useGoTo(state);
  const f = state.fields ?? {};
  const today = new Date().toISOString().slice(0, 10);

  return (
    <form action={action} className="mt-6 space-y-5" noValidate>
      <FormProblem error={state.error} />
      <Field label="Full name" hint="As on their birth certificate." error={f.full_name}>
        <input name="full_name" defaultValue={initial.full_name} autoComplete="off" maxLength={120} className={inputClass} />
      </Field>
      <div className="grid gap-5 sm:grid-cols-2">
        <Field label="Admission number" hint="Such as SAM/0123" error={f.admission_no}>
          <input name="admission_no" defaultValue={initial.admission_no} autoComplete="off" maxLength={30} className={inputClass} />
        </Field>
        <Field label="Class" error={f.class_id}>
          <select name="class_id" defaultValue={initial.class_id} className={inputClass}>
            <option value="">Choose a class</option>
            {classes.map((c) => (
              <option key={c.id} value={c.id}>
                {c.label}
              </option>
            ))}
          </select>
        </Field>
      </div>
      <fieldset>
        <legend className="text-body font-bold">
          Gender <span className="font-normal text-ink-muted">(optional)</span>
        </legend>
        <div className="mt-1 grid grid-cols-2 gap-2">
          {[
            ["female", "Female"],
            ["male", "Male"],
          ].map(([value, label]) => (
            <label
              key={value}
              className="flex min-h-12 cursor-pointer items-center gap-3 rounded-[6px] border border-line-strong bg-surface px-3 text-body transition-colors hover:border-ink has-[:checked]:border-ink has-[:checked]:bg-surface-sunk"
            >
              <input type="radio" name="gender" value={value} defaultChecked={initial.gender === value} className="h-5 w-5 accent-[var(--color-ink)]" />
              {label}
            </label>
          ))}
        </div>
        {f.gender && <span className="mt-1 block text-caption font-bold text-danger-ink">{f.gender}</span>}
      </fieldset>
      <div className="grid gap-5 sm:grid-cols-2">
        <Field label="Date of birth (optional)" error={f.date_of_birth}>
          <input type="date" name="date_of_birth" defaultValue={initial.date_of_birth} max={today} className={inputClass} />
        </Field>
        <Field label="Admission date (optional)" error={f.admission_date}>
          <input type="date" name="admission_date" defaultValue={initial.admission_date} max={today} className={inputClass} />
        </Field>
      </div>
      <button type="submit" disabled={pending} className={`${primaryButtonClass} sm:w-auto`}>
        {pending ? "Saving…" : submitLabel}
      </button>
    </form>
  );
}
