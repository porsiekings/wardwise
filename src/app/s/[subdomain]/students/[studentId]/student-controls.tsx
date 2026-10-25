"use client";

import { useActionState, useId, useState, useSyncExternalStore } from "react";
import { useRouter } from "next/navigation";
import { ActionButton } from "@/components/action-button";
import { Field, TemporaryPassword } from "@/components/field";
import { cardClass, errorClass, hintClass, inputClass, primaryButtonClass, secondaryButtonClass, textButtonClass } from "@/components/ui";
import { useGoTo } from "@/components/use-go-to";
import { shrinkPhoto } from "@/lib/shrink-photo";
import { capitalise, RELATIONSHIPS, statusLabel, STATUSES, type StudentStatus } from "@/lib/students";
import {
  giveLogin,
  linkGuardian,
  makeMainContact,
  removeStudentPhoto,
  setStudentPhoto,
  setStudentStatus,
  unlinkGuardian,
  type RecordState,
} from "../actions";
import { FormProblem } from "../parts";

const noChanges = () => () => {};

/** Choose, shrink and store a student photo (private; shown only to staff who may see the student). */
export function PhotoControls({ studentId, hasPhoto }: { studentId: string; hasPhoto: boolean }) {
  const id = useId();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const ready = useSyncExternalStore(noChanges, () => true, () => false);

  async function pick(file: File | undefined) {
    if (!file) return;
    setError(null);
    setBusy(true);
    try {
      const blob = await shrinkPhoto(file, 600);
      const form = new FormData();
      form.set("file", new File([blob], "photo", { type: blob.type || file.type }));
      const result = await setStudentPhoto(studentId, form);
      if (result.error) setError(result.error);
      else if (result.goTo) router.push(result.goTo);
    } catch {
      setError("That photo couldn't be read. Try a JPG or PNG photo.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
      <label htmlFor={id} className={`${secondaryButtonClass} cursor-pointer sm:w-auto ${busy ? "opacity-60" : ""}`}>
        {busy ? "Saving…" : hasPhoto ? "Change photo" : "Add a photo"}
      </label>
      <input
        id={id}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        className="sr-only"
        disabled={busy || !ready}
        onChange={(e) => pick(e.target.files?.[0])}
      />
      {hasPhoto && (
        <ActionButton
          action={removeStudentPhoto.bind(null, studentId)}
          label="Remove photo"
          pendingLabel="Removing…"
          className={`${textButtonClass} font-normal`}
        />
      )}
      {error && (
        <p role="alert" className={`${errorClass} w-full`}>
          {error}
        </p>
      )}
    </div>
  );
}

export function GuardianActions({
  studentId,
  guardianId,
  name,
  isPrimary,
}: {
  studentId: string;
  guardianId: string;
  name: string;
  isPrimary: boolean;
}) {
  return (
    <div className="mt-2 flex flex-wrap gap-x-2">
      {!isPrimary && (
        <ActionButton
          action={makeMainContact.bind(null, studentId, guardianId)}
          label={`Make ${name} the main contact`}
          pendingLabel="Saving…"
          className={`${textButtonClass} -ml-2 font-normal`}
        />
      )}
      <ActionButton
        action={unlinkGuardian.bind(null, studentId, guardianId)}
        label={`Remove ${name} from this student`}
        pendingLabel="Removing…"
        className={`${textButtonClass} -ml-2 font-normal`}
      />
    </div>
  );
}

export function LinkGuardianForm({ studentId, first }: { studentId: string; first: boolean }) {
  const [state, action, pending] = useActionState<RecordState, FormData>(linkGuardian.bind(null, studentId), {});
  useGoTo(state);
  const f = state.fields ?? {};
  const listId = useId();
  return (
    <form action={action} className="mt-4 space-y-4" noValidate>
      <FormProblem error={state.error} />
      <Field
        label="Phone number"
        hint="If this number is already on file (a brother or sister's parent), that parent is linked."
        error={f.phone}
      >
        <input name="phone" type="tel" inputMode="tel" autoComplete="off" className={inputClass} />
      </Field>
      <Field label="Full name" error={f.full_name}>
        <input name="full_name" autoComplete="off" maxLength={120} className={inputClass} />
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Relationship" hint="Such as mother, father or guardian" error={f.relationship}>
          <input name="relationship" list={listId} maxLength={30} className={inputClass} />
          <datalist id={listId}>
            {RELATIONSHIPS.map((r) => (
              <option key={r} value={capitalise(r)} />
            ))}
          </datalist>
        </Field>
        <Field label="Email (optional)" error={f.email}>
          <input name="email" type="email" autoComplete="off" className={inputClass} />
        </Field>
      </div>
      {!first && (
        <label className="flex min-h-12 cursor-pointer items-center gap-3 text-body">
          <input type="checkbox" name="is_primary" value="yes" className="h-5 w-5 accent-[var(--color-ink)]" />
          Make them the main contact
        </label>
      )}
      <button type="submit" disabled={pending} className={`${primaryButtonClass} sm:w-auto`}>
        {pending ? "Saving…" : "Add parent"}
      </button>
    </form>
  );
}

export function StatusForm({ studentId, status }: { studentId: string; status: StudentStatus }) {
  const [state, action, pending] = useActionState<RecordState, FormData>(setStudentStatus.bind(null, studentId), {});
  useGoTo(state);
  return (
    <form action={action} className="mt-3 space-y-3">
      <fieldset>
        <legend className="sr-only">Choose their status</legend>
        <div className="grid gap-2 sm:grid-cols-2">
          {STATUSES.map((s) => (
            <label
              key={s}
              className="flex min-h-12 cursor-pointer items-center gap-3 rounded-[6px] border border-line-strong bg-surface px-3 text-body transition-colors hover:border-ink has-[:checked]:border-ink has-[:checked]:bg-surface-sunk"
            >
              <input type="radio" name="status" value={s} defaultChecked={s === status} className="h-5 w-5 accent-[var(--color-ink)]" />
              {statusLabel[s]}
            </label>
          ))}
        </div>
      </fieldset>
      {state.error && (
        <p role="alert" className={errorClass}>
          {state.error}
        </p>
      )}
      <button type="submit" disabled={pending} className={`${secondaryButtonClass} sm:w-auto`}>
        {pending ? "Saving…" : "Save status"}
      </button>
    </form>
  );
}

/** Gives a parent (by their phone) or a student (by an email or phone) a login, from their record. */
export function GiveLoginForm({
  role,
  recordId,
  name,
  phone,
}: {
  role: "parent" | "student";
  recordId: string;
  name: string;
  phone?: string;
}) {
  const [state, action, pending] = useActionState<RecordState, FormData>(giveLogin.bind(null, role, recordId), {});
  if (state.temporaryPassword) {
    return (
      <div className="mt-3 space-y-3">
        <TemporaryPassword password={state.temporaryPassword} name={name} />
        <p className="text-body">
          {role === "parent" ? `They sign in with their phone number, ${phone}.` : "They sign in with the email or phone you gave."}
        </p>
      </div>
    );
  }
  return (
    <form action={action} className="mt-3 space-y-3" noValidate>
      <FormProblem error={state.error} />
      {role === "student" && (
        <Field label="Signs in with" hint="An email address or phone number that is the student's own." error={state.fields?.login}>
          <input name="login" autoComplete="off" className={inputClass} />
        </Field>
      )}
      {role === "parent" && <p className={hintClass}>They will sign in with their phone number, {phone}.</p>}
      <button type="submit" disabled={pending} className={`${secondaryButtonClass} sm:w-auto`}>
        {pending ? "Making their login…" : `Give ${name} a login`}
      </button>
    </form>
  );
}

export function Card({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className={`${cardClass} mt-6`}>
      <h2 className="text-heading font-bold">{title}</h2>
      {children}
    </section>
  );
}
