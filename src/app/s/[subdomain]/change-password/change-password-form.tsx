"use client";

import { useActionState } from "react";
import { Field } from "@/components/field";
import { errorClass, inputClass, primaryButtonClass } from "@/components/ui";
import { useGoTo } from "@/components/use-go-to";
import { changePassword, type FormState } from "../actions";

export function ChangePasswordForm({ subdomain }: { subdomain: string }) {
  const [state, action, pending] = useActionState<FormState, FormData>(changePassword.bind(null, subdomain), {});
  useGoTo(state);

  return (
    <form action={action} className="mt-6 space-y-4">
      <Field
        label="New password"
        hint="At least 10 characters, with letters and numbers."
        error={state.fields?.password}
      >
        <input name="password" type="password" autoComplete="new-password" required className={inputClass} />
      </Field>
      <Field label="Type it again" error={state.fields?.confirm}>
        <input name="confirm" type="password" autoComplete="new-password" required className={inputClass} />
      </Field>
      {state.error && (
        <p role="alert" className={errorClass}>
          {state.error}
        </p>
      )}
      <button type="submit" disabled={pending} className={primaryButtonClass}>
        {pending ? "Saving…" : "Save password"}
      </button>
    </form>
  );
}
