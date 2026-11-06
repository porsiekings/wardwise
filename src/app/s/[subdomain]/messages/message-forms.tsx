"use client";

import { useActionState } from "react";
import { choiceClass, errorClass, secondaryButtonClass } from "@/components/ui";
import { useGoTo } from "@/components/use-go-to";
import { saveGuardianChoices, type MessageFormState } from "./actions";

/** Which messages a parent asked for (FR-6.6). Absence alerts always go: they are safety alerts. */
export function GuardianChoicesForm({ guardianId, arrivals, departures }: { guardianId: string; arrivals: boolean; departures: boolean }) {
  const [state, action, pending] = useActionState<MessageFormState, FormData>(saveGuardianChoices.bind(null, guardianId), {});
  useGoTo(state);
  return (
    <form action={action} className="space-y-3">
      <fieldset>
        <legend className="sr-only">Messages this parent gets</legend>
        <div className="grid gap-2.5 sm:grid-cols-2">
          <label className={choiceClass}>
            <input type="checkbox" name="arrivals" defaultChecked={arrivals} className="h-5 w-5 accent-[var(--color-brand)]" />
            <span className="font-bold">When their child arrives</span>
          </label>
          <label className={choiceClass}>
            <input type="checkbox" name="departures" defaultChecked={departures} className="h-5 w-5 accent-[var(--color-brand)]" />
            <span className="font-bold">When their child leaves</span>
          </label>
        </div>
      </fieldset>
      <p className="text-caption text-ink-muted">Absence alerts always go, because they are about the child&apos;s safety.</p>
      {state.error && (
        <p role="alert" className={errorClass}>
          {state.error}
        </p>
      )}
      <button type="submit" disabled={pending} className={`${secondaryButtonClass} sm:w-auto`}>
        {pending ? "Saving…" : "Save message choices"}
      </button>
    </form>
  );
}
