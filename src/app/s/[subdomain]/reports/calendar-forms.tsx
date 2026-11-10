"use client";

import { useActionState } from "react";
import { Field } from "@/components/field";
import { choiceClass, errorClass, inputClass, primaryButtonClass, secondaryButtonClass } from "@/components/ui";
import { useGoTo } from "@/components/use-go-to";
import { addNonSchoolDay, excuseAbsence, saveAbsenceAuto, type CalendarFormState } from "./actions";

function Problem({ state }: { state: CalendarFormState }) {
  return state.error ? (
    <p role="alert" className={errorClass}>
      {state.error}
    </p>
  ) : null;
}

export function NonSchoolDayForm() {
  const [state, action, pending] = useActionState<CalendarFormState, FormData>(addNonSchoolDay, {});
  useGoTo(state);
  return (
    <form action={action} className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-[12rem_minmax(0,1fr)]">
        <Field label="Day" error={state.fields?.day}>
          <input type="date" name="day" required className={inputClass} />
        </Field>
        <Field label="Name" hint="For example: Independence Day, mid-term break, inter-house sports." error={state.fields?.name}>
          <input name="name" maxLength={80} required className={inputClass} />
        </Field>
      </div>
      <Problem state={state} />
      <button type="submit" disabled={pending} className={`${primaryButtonClass} sm:w-auto`}>
        {pending ? "Saving…" : "Add the day"}
      </button>
    </form>
  );
}

export function ExcuseForm({ studentId, today }: { studentId: string; today: string }) {
  const [state, action, pending] = useActionState<CalendarFormState, FormData>(excuseAbsence.bind(null, studentId), {});
  useGoTo(state);
  return (
    <form action={action} className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="First day" error={state.fields?.from}>
          <input type="date" name="from" defaultValue={today} required className={inputClass} />
        </Field>
        <Field label="Last day" hint="Leave as the first day for one day." error={state.fields?.to}>
          <input type="date" name="to" defaultValue={today} className={inputClass} />
        </Field>
      </div>
      <Field label="Reason" hint="Shown in every attendance report." error={state.fields?.reason}>
        <input name="reason" maxLength={200} required className={inputClass} />
      </Field>
      <Problem state={state} />
      <button type="submit" disabled={pending} className={primaryButtonClass}>
        {pending ? "Saving…" : "Excuse the absence"}
      </button>
    </form>
  );
}

export function AbsenceAutoForm({ auto, at }: { auto: boolean; at: string }) {
  const [state, action, pending] = useActionState<CalendarFormState, FormData>(saveAbsenceAuto, {});
  useGoTo(state);
  return (
    <form action={action} className="space-y-4">
      <label className={choiceClass}>
        <input type="checkbox" name="auto" defaultChecked={auto} className="h-5 w-5 accent-[var(--color-brand)]" />
        <span className="font-bold">Send absence alerts automatically on school days</span>
      </label>
      <Field label="At" hint="Parents of students not in by then get one alert. Never on weekends or holidays." error={state.fields?.at}>
        <input type="time" name="at" defaultValue={at.slice(0, 5)} required className={`${inputClass} sm:max-w-[12rem]`} />
      </Field>
      <Problem state={state} />
      <button type="submit" disabled={pending} className={`${secondaryButtonClass} sm:w-auto`}>
        {pending ? "Saving…" : "Save absence alerts"}
      </button>
    </form>
  );
}
