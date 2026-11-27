"use client";

import Link from "next/link";
import { useState } from "react";

// The children's cards on a parent's home (look D, 25 November 2026). On phones they stack like
// bank cards in a wallet, each showing its name and today's status, and "Show all" fans them out.
// From tablet width they sit side by side. Photos come in step 9; until then, initials.

export type FamilyCard = {
  id: string;
  name: string;
  initials: string;
  classLabel: string;
  status: React.ReactNode;
  href?: string;
  /** The child's approved photo (step 9), a short-lived private link. */
  photo?: string | null;
  /** For example "New photo waiting for the school". */
  note?: string;
};

// Deep colours with white text (each at least 4.5:1): the school's colour, gold, blue and red.
const DECKS = [
  "bg-[linear-gradient(135deg,color-mix(in_srgb,var(--color-brand)_80%,black),var(--color-brand))]",
  "bg-[linear-gradient(135deg,#6b4200,#8f5800)]",
  "bg-[linear-gradient(135deg,#1a3a85,#1e4fb8)]",
  "bg-[linear-gradient(135deg,#7d1216,#a3201a)]",
];

export function FamilyCards({ cards, label }: { cards: FamilyCard[]; label: string }) {
  const [open, setOpen] = useState(false);
  const stacked = cards.length > 1 && !open;
  return (
    <div className="grid">
      <ul aria-label={label} data-stack={stacked || undefined} className="grid sm:grid-cols-2 sm:gap-4 lg:grid-cols-3">
        {cards.map((c, i) => (
          <li
            key={c.id}
            className={`relative rounded-[26px] p-5 text-white shadow-[inset_0_1px_0_rgb(255_255_255/0.25),0_-10px_30px_-12px_rgb(0_0_0/0.35),0_18px_36px_-20px_rgb(0_0_0/0.5)] transition-[margin,padding] duration-500 ease-[cubic-bezier(0.2,0.8,0.2,1)] sm:mt-0 sm:pb-5 ${
              DECKS[i % DECKS.length]
            } ${i > 0 ? (stacked ? "-mt-[60px]" : "mt-3") : ""} ${stacked && i < cards.length - 1 ? "pb-[76px]" : ""}`}
          >
            {/* The whole card opens the child's academics (step 8). */}
            {c.href && (
              <Link href={c.href} className="absolute inset-0 z-10 rounded-[26px]" aria-label={`${c.name}: academics and results`} />
            )}
            <div className="flex items-start gap-4 lg:flex-col lg:gap-3">
              {c.photo ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={c.photo} alt="" width={56} height={56} className="h-14 w-14 shrink-0 rounded-[18px] object-cover shadow-[0_0_0_2px_rgb(255_255_255/0.6)]" />
              ) : (
                <span
                  aria-hidden
                  className="grid h-14 w-14 shrink-0 place-items-center rounded-[18px] bg-white/20 font-display text-[20px] font-extrabold shadow-[inset_0_0_0_1px_rgb(255_255_255/0.35)]"
                >
                  {c.initials}
                </span>
              )}
              <span className="min-w-0 flex-1">
                <span className="block font-display text-[21px] font-extrabold leading-tight [overflow-wrap:anywhere]">{c.name}</span>
                <span className="mt-1.5 block">{c.status}</span>
                <span className="mt-1.5 block text-caption font-bold text-white">
                  {c.classLabel}
                  {c.href && <span aria-hidden> · Results and academics ›</span>}
                </span>
                {c.note && <span className="mt-1.5 block text-caption font-bold text-white">{c.note}</span>}
              </span>
            </div>
          </li>
        ))}
      </ul>
      {cards.length > 1 && (
        <button
          type="button"
          aria-expanded={open}
          onClick={() => setOpen((o) => !o)}
          className="mt-4 inline-flex min-h-12 items-center justify-self-center rounded-[16px] bg-surface px-5 font-bold text-ink shadow-panel transition-transform active:scale-[0.97] sm:hidden"
        >
          {open ? "Stack them again" : `Show all ${cards.length}`}
        </button>
      )}
    </div>
  );
}
