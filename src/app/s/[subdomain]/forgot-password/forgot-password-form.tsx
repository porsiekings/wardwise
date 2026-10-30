"use client";

import { useActionState } from "react";
import { Field } from "@/components/field";
import { inputClass, primaryButtonClass } from "@/components/ui";
import { forgotPassword, type FormState } from "../actions";

export function ForgotPasswordForm() {
  const [state, action, pending] = useActionState<FormState, FormData>(forgotPassword, {});

  if (state.notice) {
    return (
      <p role="status" className="mt-6 rounded-[12px] bg-success-tint px-4 py-3 text-body text-success-ink">
        {state.notice}
      </p>
    );
  }

  return (
    <form action={action} className="mt-6 space-y-4">
      <Field label="Email address" error={state.fields?.email}>
        <input name="email" type="email" autoComplete="email" required className={inputClass} />
      </Field>
      <button type="submit" disabled={pending} className={primaryButtonClass}>
        {pending ? "Sending…" : "Send me a link"}
      </button>
    </form>
  );
}
