"use client";

import Link from "next/link";
import { useActionState } from "react";
import { Field, TemporaryPassword } from "@/components/field";
import { errorClass, inputClass, primaryButtonClass, secondaryButtonClass } from "@/components/ui";
import { roleLabel, type Role } from "@/lib/roles";
import { addPerson, type FormState } from "../../actions";

export function AddPersonForm({ roles }: { roles: Role[] }) {
  const [state, action, pending] = useActionState<FormState, FormData>(addPerson, {});

  if (state.temporaryPassword && state.personId) {
    return (
      <div className="mt-6 space-y-4">
        <TemporaryPassword password={state.temporaryPassword} />
        <div className="grid gap-3 sm:grid-cols-2">
          <Link href={`/people/${state.personId}`} className={primaryButtonClass}>
            See their account
          </Link>
          <Link href="/people" className={secondaryButtonClass}>
            Back to people
          </Link>
        </div>
      </div>
    );
  }

  const fields = state.fields ?? {};
  return (
    <form action={action} className="mt-6 space-y-5" noValidate>
      <Field label="Full name" error={fields.full_name}>
        <input name="full_name" autoComplete="off" required className={inputClass} />
      </Field>
      <Field
        label="Email or phone number"
        hint="What they'll sign in with, for example ada@example.com or 0803 123 4567."
        error={fields.login}
      >
        <input name="login" autoComplete="off" autoCapitalize="none" spellCheck={false} required className={inputClass} />
      </Field>
      <fieldset>
        <legend className="text-body font-bold">What do they do?</legend>
        <div className="mt-2 grid gap-2 sm:grid-cols-2">
          {roles.map((r) => (
            <label
              key={r}
              className="flex min-h-12 cursor-pointer items-center gap-3 rounded-[6px] border border-line-strong bg-surface px-3 text-body transition-colors hover:border-ink has-[:checked]:border-ink has-[:checked]:bg-surface-sunk"
            >
              <input type="radio" name="role" value={r} required className="h-5 w-5 accent-[var(--color-ink)]" />
              {roleLabel[r]}
            </label>
          ))}
        </div>
        {fields.role && <span className={errorClass}>{fields.role}</span>}
      </fieldset>
      {state.error && (
        <p role="alert" className={errorClass}>
          {state.error}
        </p>
      )}
      <button type="submit" disabled={pending} className={primaryButtonClass}>
        {pending ? "Adding…" : "Add person"}
      </button>
    </form>
  );
}
