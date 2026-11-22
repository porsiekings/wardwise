"use client";

import { useState, useTransition } from "react";
import { errorClass, secondaryButtonClass } from "@/components/ui";
import { newBackupCodes } from "../two-step/actions";
import { BackupCodes } from "../two-step/two-step-forms";

/** Your own two-step sign-in: how many backup codes are left, and new ones (shown once). */
export function TwoStepCodes({ left }: { left: number }) {
  const [codes, setCodes] = useState<string[]>();
  const [error, setError] = useState<string>();
  const [pending, startTransition] = useTransition();

  if (codes) return <BackupCodes codes={codes} done="/settings" />;
  return (
    <div>
      <p className="text-body">
        Two-step sign-in is on.{" "}
        {left === 0
          ? "You have no backup codes left: make new ones now, in case you lose your phone."
          : `You have ${left} backup ${left === 1 ? "code" : "codes"} left for a lost phone.`}
      </p>
      <button
        type="button"
        disabled={pending}
        className={`${secondaryButtonClass} mt-3`}
        onClick={() =>
          startTransition(async () => {
            const r = await newBackupCodes();
            if (r.codes) setCodes(r.codes);
            else setError(r.error);
          })
        }
      >
        {pending ? "Making codes…" : "Make new backup codes"}
      </button>
      {error && (
        <p role="alert" className={errorClass}>
          {error}
        </p>
      )}
      <p className="mt-2 text-caption text-ink-muted">New codes replace the old ones, which stop working.</p>
    </div>
  );
}
