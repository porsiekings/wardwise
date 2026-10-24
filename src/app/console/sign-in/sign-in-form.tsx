"use client";

import { useActionState } from "react";
import { signIn, type FormState } from "../actions";
import { useGoTo } from "@/components/use-go-to";
import { errorClass, inputClass, labelClass, primaryButtonClass } from "@/components/ui";

export function SignInForm() {
  const [state, action, pending] = useActionState<FormState, FormData>(signIn, {});
  useGoTo(state);

  return (
    <form action={action} className="mt-6 space-y-4">
      <label className={labelClass}>
        Email
        <input name="email" type="email" autoComplete="username" required className={inputClass} />
      </label>
      <label className={labelClass}>
        Password
        <input
          name="password"
          type="password"
          autoComplete="current-password"
          required
          className={inputClass}
        />
      </label>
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
