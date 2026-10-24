"use client";

import { useActionState } from "react";
import { Field, TemporaryPassword } from "@/components/field";
import { errorClass, inputClass, primaryButtonClass, secondaryButtonClass } from "@/components/ui";
import { useGoTo } from "@/components/use-go-to";
import { setProprietor, type FormState } from "../../actions";

export function ProprietorForm({ schoolId, replacing }: { schoolId: string; replacing: boolean }) {
  const [state, action, pending] = useActionState<FormState, FormData>(setProprietor.bind(null, schoolId), {});
  useGoTo(state);

  if (state.temporaryPassword) {
    return (
      <div className="mt-4 space-y-3">
        <TemporaryPassword password={state.temporaryPassword} />
        <p className="text-body text-ink-muted">
          They sign in at the school&apos;s own address. Refresh this page to see them as proprietor.
        </p>
      </div>
    );
  }

  return (
    <form action={action} className="mt-4 space-y-4" noValidate>
      <h3 className="text-body font-bold">{replacing ? "Replace the proprietor" : "Set the proprietor"}</h3>
      {replacing && (
        <p className="text-body text-ink-muted">
          The current proprietor&apos;s account will be switched off as soon as the new one is set.
        </p>
      )}
      <Field label="Full name">
        <input name="full_name" autoComplete="off" required className={inputClass} />
      </Field>
      <Field
        label="Email or phone number"
        hint="What they'll sign in with, for example ada@example.com or 0803 123 4567."
        error={state.loginFieldError}
      >
        <input name="login" autoComplete="off" autoCapitalize="none" spellCheck={false} required className={inputClass} />
      </Field>
      {state.error && (
        <p role="alert" className={errorClass}>
          {state.error}
        </p>
      )}
      <button type="submit" disabled={pending} className={replacing ? secondaryButtonClass : primaryButtonClass}>
        {pending ? "Saving…" : replacing ? "Replace proprietor" : "Set proprietor"}
      </button>
    </form>
  );
}
