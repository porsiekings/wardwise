// Shared looks for the signed-in app (Option E, chosen by the owner on 28 October 2026):
// soft rounded panels, tappable rows instead of underlined links, and buttons that press in.
// 48px+ tap targets everywhere; movement is switched off by "reduce motion" (globals.css).

/** Centres content and lines it up on every screen size (signed-out pages). */
export const containerClass = "mx-auto w-full max-w-2xl px-4 sm:px-6";

export const inputClass =
  "mt-1.5 block w-full min-h-[52px] rounded-[14px] border-2 border-line-strong bg-surface px-4 text-body font-normal text-ink " +
  "transition-[border-color,box-shadow] duration-150 hover:border-ink focus:border-ink";

export const labelClass = "block text-body font-bold";

export const hintClass = "mt-1 block text-caption font-normal text-ink-muted";

export const errorClass = "mt-1 block text-caption font-bold text-danger-ink";

/** Pressing a button or a tappable card shrinks it slightly, like an app. */
export const pressClass = "transition-transform duration-150 active:scale-[0.97] motion-reduce:active:scale-100";

const button =
  `inline-flex min-h-[52px] w-full items-center justify-center gap-2.5 rounded-[16px] px-5 text-body font-bold ${pressClass} ` +
  "disabled:opacity-60";

/** The main action, in the school's colour (white text on it is checked at 4.5:1 when a school is added). */
export const primaryButtonClass = `${button} bg-brand text-on-brand shadow-[0_10px_24px_-12px_color-mix(in_srgb,var(--color-brand)_90%,transparent)] hover:brightness-110`;

/** A quiet action on a soft grey fill. */
export const secondaryButtonClass = `${button} bg-surface-sunk text-ink hover:bg-line`;

/** For blocking, removing and other actions that can't simply be undone. */
export const dangerButtonClass = `${button} bg-danger-tint text-danger-ink hover:bg-[#f9dcdd]`;

/** A small text button (used inside sentences and lists, never for main actions). */
export const textButtonClass =
  "inline-flex min-h-12 items-center rounded-[12px] px-3 text-body font-bold text-brand hover:bg-surface-sunk";

/** A soft white panel. */
export const cardClass = "rounded-[24px] bg-surface p-5 shadow-panel";

/** A panel you can tap. */
export const cardLinkClass = `${cardClass} block transition-[transform,box-shadow] duration-150 hover:shadow-lift active:scale-[0.98] motion-reduce:active:scale-100`;

/** Wraps freshly loaded content so it fades in instead of popping. */
export const fadeInClass = "motion-safe:animate-fade-in";

/** A small soft button for secondary actions inside a list or panel. */
export const chipButtonClass = `inline-flex min-h-12 items-center gap-2 rounded-[14px] bg-surface-sunk px-3.5 text-caption font-bold text-ink hover:bg-line ${pressClass}`;

/** A choice you tap (a radio button in a big rounded box); the chosen one turns the school's colour. */
export const choiceClass =
  `flex min-h-14 cursor-pointer items-center gap-3 rounded-[16px] border-2 border-line bg-surface px-4 font-bold transition-colors ` +
  `hover:border-ink-muted has-[:checked]:border-brand has-[:checked]:bg-brand-tint has-[:checked]:text-brand ${pressClass}`;
