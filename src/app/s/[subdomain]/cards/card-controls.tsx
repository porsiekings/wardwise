"use client";

import { useActionState } from "react";
import { dangerButtonClass, errorClass, pressClass, primaryButtonClass, secondaryButtonClass } from "@/components/ui";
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
    <form action={action} className="space-y-4">
      <fieldset>
        <legend className="mb-2 text-body font-bold">Why does it need replacing?</legend>
        <div className="grid grid-cols-2 gap-2.5">
          {REASONS.map(([value, label]) => (
            <label
              key={value}
              className={`flex min-h-16 cursor-pointer items-center gap-3 rounded-[16px] border-2 border-line bg-surface px-4 font-bold transition-colors hover:border-ink-muted has-[:checked]:border-brand has-[:checked]:bg-brand-tint has-[:checked]:text-brand ${pressClass}`}
            >
              <input type="radio" name="reason" value={value} required className="h-5 w-5 accent-[var(--color-brand)]" />
              {label}
            </label>
          ))}
        </div>
      </fieldset>
      {state.error && (
        <p role="alert" className={errorClass}>
          {state.error}
        </p>
      )}
      <button type="submit" disabled={pending} className={dangerButtonClass}>
        {pending ? "Replacing the card…" : "Block the old card and make a new one"}
      </button>
    </form>
  );
}

/** Links that download one student's card, as an A4 sheet or at card size. */
export function PrintOne({ studentId }: { studentId: string }) {
  const base = `/cards/print?which=student&student=${studentId}`;
  return (
    <div className="grid gap-2.5 sm:grid-cols-2">
      <a href={`${base}&format=sheet`} className={primaryButtonClass}>
        Print this card (A4)
      </a>
      <a href={`${base}&format=single`} className={secondaryButtonClass}>
        Card printer size
      </a>
    </div>
  );
}
