"use client";

import { useActionState } from "react";
import type { FormState } from "./actions";
import { useGoTo } from "./use-go-to";
import { errorClass } from "@/components/ui";

/** A one-button form for actions with no fields, such as Sign out or Disable school. */
export function ActionButton({
  action,
  label,
  pendingLabel,
  className,
}: {
  action: () => Promise<FormState>;
  label: string;
  pendingLabel: string;
  className: string;
}) {
  const [state, formAction, pending] = useActionState<FormState>(action, {});
  useGoTo(state);

  return (
    <form action={formAction}>
      <button type="submit" disabled={pending} className={className}>
        {pending ? pendingLabel : label}
      </button>
      {state.error && (
        <p role="alert" className={errorClass}>
          {state.error}
        </p>
      )}
    </form>
  );
}
