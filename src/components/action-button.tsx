"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { errorClass } from "@/components/ui";

/**
 * A button for actions with no fields, such as Sign out or Delete this post.
 * It moves the browser itself once the action answers, so the move still happens when
 * the current page no longer exists afterwards (for example, after deleting a post).
 */
export function ActionButton({
  action,
  label,
  pendingLabel,
  className,
}: {
  action: () => Promise<{ error?: string; goTo?: string }>;
  label: string;
  pendingLabel: string;
  className: string;
}) {
  const router = useRouter();
  const [error, setError] = useState<string>();
  const [pending, startTransition] = useTransition();

  function run() {
    setError(undefined);
    startTransition(async () => {
      const result = await action();
      if (result.error) setError(result.error);
      else if (result.goTo) router.push(result.goTo);
    });
  }

  return (
    <div>
      <button type="button" disabled={pending} className={className} onClick={run}>
        {pending ? pendingLabel : label}
      </button>
      {error && (
        <p role="alert" className={errorClass}>
          {error}
        </p>
      )}
    </div>
  );
}
