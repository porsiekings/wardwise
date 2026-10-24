"use client";

import { useActionState } from "react";
import { Field } from "@/components/field";
import { errorClass, inputClass, primaryButtonClass } from "@/components/ui";
import { useGoTo } from "@/components/use-go-to";
import { signIn, type FormState } from "../actions";

export function SignInForm({ subdomain }: { subdomain: string }) {
  const [state, action, pending] = useActionState<FormState, FormData>(signIn.bind(null, subdomain), {});
  useGoTo(state);

  return (
    <form action={action} className="mt-6 space-y-4">
      <Field label="Email or phone number">
        <input
          name="login"
          autoComplete="username"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          required
          className={inputClass}
        />
      </Field>
      <Field label="Password">
        <input name="password" type="password" autoComplete="current-password" required className={inputClass} />
      </Field>
      {state.error && (
        <p role="alert" className={errorClass}>
          {state.error}
        </p>
      )}
      <button type="submit" disabled={pending} className={primaryButtonClass}>
        {pending ? "Signing in…" : "Sign in"}
      </button>
    </form>
  );
}
