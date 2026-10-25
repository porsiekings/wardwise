"use client";

import { useActionState, useId } from "react";
import { Field } from "@/components/field";
import { inputClass, primaryButtonClass, secondaryButtonClass } from "@/components/ui";
import { useGoTo } from "@/components/use-go-to";
import { CONSENT_METHODS } from "@/lib/students";
import { recordConsent, updateGuardian, type RecordState } from "../../students/actions";
import { FormProblem } from "../../students/parts";

export function GuardianForm({
  guardianId,
  initial,
}: {
  guardianId: string;
  initial: { full_name: string; phone: string; email: string; address: string };
}) {
  const [state, action, pending] = useActionState<RecordState, FormData>(updateGuardian.bind(null, guardianId), {});
  useGoTo(state);
  const f = state.fields ?? {};
  return (
    <form action={action} className="mt-4 space-y-4" noValidate>
      <FormProblem error={state.error} />
      <Field label="Full name" error={f.full_name}>
        <input name="full_name" defaultValue={initial.full_name} maxLength={120} className={inputClass} />
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Phone number" hint="Messages about their children go here." error={f.phone}>
          <input name="phone" type="tel" inputMode="tel" defaultValue={initial.phone} className={inputClass} />
        </Field>
        <Field label="Email (optional)" error={f.email}>
          <input name="email" type="email" defaultValue={initial.email} className={inputClass} />
        </Field>
      </div>
      <Field label="Address (optional)" error={f.address}>
        <textarea name="address" defaultValue={initial.address} rows={2} maxLength={300} className={`${inputClass} py-3`} />
      </Field>
      <button type="submit" disabled={pending} className={`${primaryButtonClass} sm:w-auto`}>
        {pending ? "Saving…" : "Save details"}
      </button>
    </form>
  );
}

/** NDPA: written consent, collected at admission (PRD privacy section). */
export function ConsentForm({ guardianId, initial }: { guardianId: string; initial: { on: string; method: string } }) {
  const [state, action, pending] = useActionState<RecordState, FormData>(recordConsent.bind(null, guardianId), {});
  useGoTo(state);
  const f = state.fields ?? {};
  const listId = useId();
  const today = new Date().toISOString().slice(0, 10);
  return (
    <form action={action} className="mt-4 space-y-4" noValidate>
      <FormProblem error={state.error} />
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Date they gave consent" error={f.consent_on}>
          <input type="date" name="consent_on" defaultValue={initial.on} max={today} className={inputClass} />
        </Field>
        <Field label="How they gave it" hint="Such as Paper form" error={f.consent_method}>
          <input name="consent_method" list={listId} defaultValue={initial.method} maxLength={60} className={inputClass} />
          <datalist id={listId}>
            {CONSENT_METHODS.map((m) => (
              <option key={m} value={m} />
            ))}
          </datalist>
        </Field>
      </div>
      <button type="submit" disabled={pending} className={`${secondaryButtonClass} sm:w-auto`}>
        {pending ? "Saving…" : "Save consent"}
      </button>
    </form>
  );
}
