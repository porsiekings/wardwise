"use client";

import { useActionState } from "react";
import { Field } from "@/components/field";
import { dangerButtonClass, errorClass, inputClass, primaryButtonClass } from "@/components/ui";
import { useGoTo } from "@/components/use-go-to";
import { clearToLeave, correctEntry, saveSchoolTimes, type GateFormState } from "./actions";

/** "08:15:00" -> "08:15" for a time box. */
const hhmm = (t: string | null) => (t ? t.slice(0, 5) : "");

export function SchoolTimesForm({
  start,
  late,
  close,
  closeFriday,
  wait,
}: {
  start: string | null;
  late: string | null;
  close: string | null;
  closeFriday: string | null;
  wait: number;
}) {
  const [state, action, pending] = useActionState<GateFormState, FormData>(saveSchoolTimes, {});
  useGoTo(state);
  const f = state.fields ?? {};
  return (
    <form action={action} className="space-y-5">
      <div className="grid gap-5 sm:grid-cols-3">
        <Field label="School starts" error={f.start}>
          <input type="time" name="start" defaultValue={hhmm(start)} required className={inputClass} />
        </Field>
        <Field label="Late after" hint="Arriving after this is marked Late." error={f.late}>
          <input type="time" name="late" defaultValue={hhmm(late)} required className={inputClass} />
        </Field>
        <Field label="School closes" hint="Leaving before this is early." error={f.close}>
          <input type="time" name="close" defaultValue={hhmm(close)} required className={inputClass} />
        </Field>
      </div>
      <Field
        label="Friday closing time (if different)"
        hint="Leave empty if school closes at the same time every day."
        error={f.close_friday}
      >
        <input type="time" name="close_friday" defaultValue={hhmm(closeFriday)} className={`${inputClass} sm:max-w-[12rem]`} />
      </Field>
      <Field
        label="Wait before the same card counts again (seconds)"
        hint="A second scan of the same student within this time is ignored. Usually 30."
        error={f.wait}
      >
        <input type="number" name="wait" min={5} max={300} defaultValue={wait} required inputMode="numeric" className={`${inputClass} sm:max-w-[12rem]`} />
      </Field>
      {state.error && (
        <p role="alert" className={errorClass}>
          {state.error}
        </p>
      )}
      <button type="submit" disabled={pending} className={`${primaryButtonClass} sm:w-auto`}>
        {pending ? "Saving…" : "Save the times"}
      </button>
    </form>
  );
}

export function CorrectEntryForm({ eventId }: { eventId: string }) {
  const [state, action, pending] = useActionState<GateFormState, FormData>(correctEntry.bind(null, eventId), {});
  useGoTo(state);
  return (
    <form action={action} className="space-y-4">
      <Field label="Why is this entry wrong?" hint="For example: scanned by mistake, or the wrong student." error={state.fields?.reason}>
        <input name="reason" maxLength={200} required className={inputClass} />
      </Field>
      <p className="text-caption text-ink-muted">
        The entry is crossed out, not deleted, and the fix is saved in the audit log with your name.
      </p>
      {state.error && (
        <p role="alert" className={errorClass}>
          {state.error}
        </p>
      )}
      <button type="submit" disabled={pending} className={dangerButtonClass}>
        {pending ? "Saving…" : "Cancel this entry"}
      </button>
    </form>
  );
}

export function EarlyDismissalForm({ studentId, reason }: { studentId: string; reason?: string }) {
  const [state, action, pending] = useActionState<GateFormState, FormData>(clearToLeave.bind(null, studentId), {});
  useGoTo(state);
  return (
    <form action={action} className="space-y-4">
      <Field label="Reason" hint="The gate officer sees this when the student checks out today." error={state.fields?.reason}>
        <input name="reason" defaultValue={reason} maxLength={200} required className={inputClass} />
      </Field>
      {state.error && (
        <p role="alert" className={errorClass}>
          {state.error}
        </p>
      )}
      <button type="submit" disabled={pending} className={primaryButtonClass}>
        {pending ? "Saving…" : "Clear to leave today"}
      </button>
    </form>
  );
}
