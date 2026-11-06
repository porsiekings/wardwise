"use client";

import { useActionState } from "react";
import { Field } from "@/components/field";
import { inputClass, primaryButtonClass } from "@/components/ui";
import { useGoTo } from "@/components/use-go-to";
import { formatPhone } from "@/lib/login-id";
import { forgotPassword, resetWithCode, type FormState } from "../actions";

/** Email: a link to choose a new password. Phone: a 6-digit code by text message, then a new password. */
export function ForgotPasswordForm({ subdomain }: { subdomain: string }) {
  const [state, action, pending] = useActionState<FormState, FormData>(forgotPassword.bind(null, subdomain), {});

  if (state.notice) {
    return (
      <p role="status" className="mt-6 rounded-[12px] bg-success-tint px-4 py-3 text-body text-success-ink">
        {state.notice}
      </p>
    );
  }
  if (state.codeFor) return <CodeForm subdomain={subdomain} phone={state.codeFor} practiceCode={state.practiceCode} />;

  return (
    <form action={action} className="mt-6 space-y-4">
      <Field label="Email or phone number" hint="The one you sign in with." error={state.fields?.login}>
        <input name="login" autoComplete="username" required className={inputClass} />
      </Field>
      <button type="submit" disabled={pending} className={primaryButtonClass}>
        {pending ? "Sending…" : "Send me a link or code"}
      </button>
    </form>
  );
}

function CodeForm({ subdomain, phone, practiceCode }: { subdomain: string; phone: string; practiceCode?: string }) {
  const [state, action, pending] = useActionState<FormState, FormData>(resetWithCode.bind(null, subdomain, phone), {});
  useGoTo(state);
  return (
    <form action={action} className="mt-6 space-y-4">
      <p role="status" className="rounded-[12px] bg-success-tint px-4 py-3 text-body text-success-ink">
        If {formatPhone(phone)} has an account at this school, we&apos;ve sent it a 6-digit code by text message. It works
        for 10 minutes.
      </p>
      {practiceCode && (
        <p className="rounded-[12px] bg-warning-tint px-4 py-3 text-body text-warning-ink">
          <b>Practice mode:</b> no real text is sent. The code is <b className="font-mono tracking-widest">{practiceCode}</b>.
        </p>
      )}
      <Field label="Code from the text message" error={state.fields?.code}>
        <input name="code" inputMode="numeric" autoComplete="one-time-code" maxLength={6} required className={inputClass} />
      </Field>
      <Field label="New password" hint="At least 10 characters, with letters and numbers." error={state.fields?.password}>
        <input name="password" type="password" autoComplete="new-password" required className={inputClass} />
      </Field>
      <Field label="New password again" error={state.fields?.confirm}>
        <input name="confirm" type="password" autoComplete="new-password" required className={inputClass} />
      </Field>
      {state.error && (
        <p role="alert" className="font-bold text-danger-ink">
          {state.error}
        </p>
      )}
      <button type="submit" disabled={pending} className={primaryButtonClass}>
        {pending ? "Saving…" : "Save my new password"}
      </button>
    </form>
  );
}
