"use client";

import { useActionState } from "react";
import { errorClass, primaryButtonClass, secondaryButtonClass } from "@/components/ui";
import { useGoTo } from "@/components/use-go-to";
import { reissueCard, type RecordState } from "../students/actions";

const REASONS = [
  ["lost", "Lost"],
  ["damaged", "Damaged"],
  ["stolen", "Stolen"],
  ["other", "Other"],
] as const;

/** FR-4.4: block the old card and make a new one, with the reason kept. */
export function ReissueForm({ studentId }: { studentId: string }) {
  const [state, action, pending] = useActionState<RecordState, FormData>(reissueCard.bind(null, studentId), {});
  useGoTo(state);
  return (
    <form action={action} className="mt-3 space-y-3">
      <fieldset>
        <legend className="text-body font-bold">Why does the card need replacing?</legend>
        <div className="mt-2 grid grid-cols-2 gap-2">
          {REASONS.map(([value, label]) => (
            <label
              key={value}
              className="flex min-h-12 cursor-pointer items-center gap-3 rounded-[6px] border border-line-strong bg-surface px-3 text-body transition-colors hover:border-ink has-[:checked]:border-ink has-[:checked]:bg-surface-sunk"
            >
              <input type="radio" name="reason" value={value} required className="h-5 w-5 accent-[var(--color-ink)]" />
              {label}
            </label>
          ))}
        </div>
      </fieldset>
      <p className="text-body text-ink-muted">The old card stops working the moment you press the button.</p>
      {state.error && (
        <p role="alert" className={errorClass}>
          {state.error}
        </p>
      )}
      <button type="submit" disabled={pending} className={`${secondaryButtonClass} sm:w-auto`}>
        {pending ? "Replacing the card…" : "Block the old card and make a new one"}
      </button>
    </form>
  );
}

/** Links that download one student's card, as an A4 sheet or at card size. */
export function PrintOne({ studentId }: { studentId: string }) {
  const base = `/cards/print?which=student&student=${studentId}`;
  return (
    <div className="mt-3 flex flex-col gap-2 sm:flex-row">
      <a href={`${base}&format=sheet`} className={`${primaryButtonClass} sm:w-auto`}>
        Print this card (A4)
      </a>
      <a href={`${base}&format=single`} className={`${secondaryButtonClass} sm:w-auto`}>
        Card printer size
      </a>
    </div>
  );
}
