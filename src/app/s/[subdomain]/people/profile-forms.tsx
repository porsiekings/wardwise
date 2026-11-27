"use client";

import { useActionState, useState, useTransition } from "react";
import { Field } from "@/components/field";
import { chipButtonClass, choiceClass, errorClass, inputClass, primaryButtonClass } from "@/components/ui";
import { useGoTo } from "@/components/use-go-to";
import { RECORD_KINDS } from "@/lib/teaching";
import { addRecord, addSubject, openRecord, renameSubject, setTeaching, type ProfileState } from "./profile-actions";

// Forms for staff profiles (step 6). Each one shows plain-English problems next to the field.

function Problem({ state }: { state: ProfileState }) {
  return state.error ? (
    <p role="alert" className={errorClass}>
      {state.error}
    </p>
  ) : null;
}

export function SubjectForm({ subjectId, name }: { subjectId?: string; name?: string }) {
  const [state, action, pending] = useActionState<ProfileState, FormData>(
    subjectId ? renameSubject.bind(null, subjectId) : addSubject,
    {},
  );
  useGoTo(state);
  return (
    <form action={action} className="space-y-4">
      <Field label="Subject" hint={subjectId ? undefined : 'For example "Data Processing" or "Music".'} error={state.fields?.name}>
        <input name="name" defaultValue={name} maxLength={40} required autoComplete="off" className={inputClass} />
      </Field>
      <Problem state={state} />
      <button type="submit" disabled={pending} className={primaryButtonClass}>
        {pending ? "Saving…" : subjectId ? "Save the name" : "Add the subject"}
      </button>
    </form>
  );
}

type ClassOption = { id: string; label: string };

/**
 * Which classes this person teaches a subject in. With `subject` fixed it changes one line
 * ("Mathematics: JSS 1A, JSS 1B"); otherwise the subject is chosen first.
 */
export function TeachingForm({
  teacherId,
  subjects,
  classes,
  subject,
  chosen = [],
}: {
  teacherId: string;
  subjects: { id: string; name: string }[];
  classes: ClassOption[];
  subject?: { id: string; name: string };
  chosen?: string[];
}) {
  const [state, action, pending] = useActionState<ProfileState, FormData>(setTeaching.bind(null, teacherId, subject?.id ?? null), {});
  useGoTo(state);
  return (
    <form action={action} className="space-y-4">
      {!subject && (
        <Field label="Subject" error={state.fields?.subject}>
          <select name="subject" required defaultValue="" className={inputClass}>
            <option value="" disabled>
              Choose a subject
            </option>
            {subjects.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </Field>
      )}
      <fieldset>
        <legend className="text-body font-bold">{subject ? `Classes for ${subject.name}` : "Classes"}</legend>
        <p className="mt-1 text-caption text-ink-muted">Tick every class they teach it in.{subject ? " Untick them all to take it away." : ""}</p>
        <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3">
          {classes.map((c) => (
            <label key={c.id} className={choiceClass}>
              <input type="checkbox" name="class" value={c.id} defaultChecked={chosen.includes(c.id)} className="h-5 w-5 accent-[var(--color-brand)]" />
              {c.label}
            </label>
          ))}
        </div>
        {state.fields?.classes && <p className={errorClass}>{state.fields.classes}</p>}
      </fieldset>
      <Problem state={state} />
      <button type="submit" disabled={pending} className={primaryButtonClass}>
        {pending ? "Saving…" : "Save"}
      </button>
    </form>
  );
}

export function RecordForm({ userId }: { userId: string }) {
  const [state, action, pending] = useActionState<ProfileState, FormData>(addRecord.bind(null, userId), {});
  useGoTo(state);
  return (
    <form action={action} className="space-y-4">
      <fieldset>
        <legend className="text-body font-bold">What is it?</legend>
        <div className="mt-2 grid gap-2">
          {RECORD_KINDS.map((k, i) => (
            <label key={k.value} className={choiceClass}>
              <input type="radio" name="kind" value={k.value} defaultChecked={i === 0} className="h-5 w-5 accent-[var(--color-brand)]" />
              {k.label}
            </label>
          ))}
        </div>
        {state.fields?.kind && <p className={errorClass}>{state.fields.kind}</p>}
      </fieldset>
      <Field label="Name of the certificate" hint='For example "B.Ed. Mathematics" or "TRCN registration".' error={state.fields?.title}>
        <input name="title" maxLength={80} required autoComplete="off" className={inputClass} />
      </Field>
      <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_9rem]">
        <Field label="Where from (optional)" hint="The university, college or body." error={state.fields?.institution}>
          <input name="institution" maxLength={80} autoComplete="off" className={inputClass} />
        </Field>
        <Field label="Year (optional)" error={state.fields?.year}>
          <input name="year" inputMode="numeric" pattern="[0-9]{4}" maxLength={4} className={inputClass} />
        </Field>
      </div>
      <Field label="The document (optional)" hint="A photo or a PDF, up to 5 MB. Kept private: only the proprietor and admins can open it." error={state.fields?.file}>
        <input
          type="file"
          name="file"
          accept="application/pdf,image/jpeg,image/png,image/webp"
          className="mt-1.5 block w-full min-h-[52px] rounded-[14px] border-2 border-dashed border-line-strong bg-surface p-3 text-body file:mr-3 file:min-h-10 file:rounded-[10px] file:border-0 file:bg-surface-sunk file:px-3 file:font-bold"
        />
      </Field>
      <Problem state={state} />
      <button type="submit" disabled={pending} className={primaryButtonClass}>
        {pending ? "Saving…" : "Add the certificate"}
      </button>
    </form>
  );
}

/** Opens a certificate's document in a new tab. The opening is logged before the link is made. */
export function OpenRecordButton({ recordId, title }: { recordId: string; title: string }) {
  const [pending, start] = useTransition();
  const [error, setError] = useState<string>();
  return (
    <div>
      <button
        type="button"
        disabled={pending}
        aria-label={`Open ${title}`}
        className={chipButtonClass}
        onClick={() => {
          setError(undefined);
          // Open the tab straight away (phones block tabs opened later), then point it at the link.
          const tab = window.open("about:blank", "_blank");
          start(async () => {
            const result = await openRecord(recordId);
            if (result.url && tab) tab.location.href = result.url;
            else if (result.url) window.location.href = result.url;
            else {
              tab?.close();
              setError(result.error);
            }
          });
        }}
      >
        {pending ? "Opening…" : "Open"}
      </button>
      {error && (
        <p role="alert" className={errorClass}>
          {error}
        </p>
      )}
    </div>
  );
}
