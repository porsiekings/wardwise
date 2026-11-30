"use client";

import { useActionState, useState } from "react";
import { errorClass, primaryButtonClass } from "@/components/ui";
import { useGoTo } from "@/components/use-go-to";
import type { DesignId } from "@/lib/card-designs";
import { saveCardDesign, type CardDesignState } from "./actions";

// The four designs as large choices, each with a picture of the school's own card.
export function DesignForm({
  current,
  choices,
}: {
  current: DesignId;
  choices: { id: DesignId; name: string; about: string; picture: React.ReactNode }[];
}) {
  const [state, action, pending] = useActionState<CardDesignState, FormData>(saveCardDesign, {});
  const [picked, setPicked] = useState<DesignId>(current);
  useGoTo(state);
  return (
    <form action={action} className="grid gap-5">
      <fieldset className="grid gap-4 md:grid-cols-2">
        <legend className="sr-only">Card design</legend>
        {choices.map((c) => (
          <label
            key={c.id}
            className="group relative grid cursor-pointer content-start gap-4 rounded-[28px] bg-surface p-5 shadow-panel ring-2 ring-transparent transition-shadow has-[:checked]:ring-brand has-[:focus-visible]:outline has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-ink"
          >
            <div className="flex items-start gap-3">
              <input
                type="radio"
                name="design"
                value={c.id}
                checked={picked === c.id}
                onChange={() => setPicked(c.id)}
                className="mt-1 h-5 w-5 flex-none accent-[var(--color-brand)] focus-visible:outline-none"
              />
              <span className="min-w-0">
                <span className="flex flex-wrap items-center gap-2 text-heading font-bold">
                  {c.name}
                  {c.id === current && <span className="rounded-full bg-brand-tint px-2.5 py-0.5 text-caption font-bold text-brand">In use</span>}
                </span>
                <span className="mt-1 block text-caption text-ink-muted">{c.about}</span>
              </span>
            </div>
            <div className="grid min-h-[230px] content-center rounded-[20px] bg-canvas px-4 py-6">{c.picture}</div>
          </label>
        ))}
      </fieldset>
      {state.error && (
        <p role="alert" className={errorClass}>
          {state.error}
        </p>
      )}
      {/* Once another design is picked, the button stays in view while scrolling. */}
      <div className={picked === current ? "" : "sticky bottom-[calc(env(safe-area-inset-bottom)+5.5rem)] z-10 lg:bottom-4"}>
        <button type="submit" disabled={pending || picked === current} className={`${primaryButtonClass} w-full sm:w-auto`}>
          {pending ? "Saving…" : picked === current ? "This design is in use" : "Use this design"}
        </button>
      </div>
    </form>
  );
}
