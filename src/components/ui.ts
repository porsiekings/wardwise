// Shared looks, following docs/DESIGN.md: 48px tap targets, visible input edges,
// gentle hover feedback for mouse users (switched off by "reduce motion" in globals.css).

/** Centres content and lines it up with the header on every screen size. */
export const containerClass = "mx-auto w-full max-w-2xl px-4 sm:px-6";

export const inputClass =
  "mt-1 block w-full min-h-12 rounded-[6px] border border-line-strong bg-surface px-3 text-body font-normal text-ink " +
  "transition-colors duration-150 hover:border-ink";

export const labelClass = "block text-body font-bold";

export const hintClass = "mt-1 block text-caption font-normal text-ink-muted";

export const errorClass = "mt-1 block text-caption font-bold text-danger-ink";

export const primaryButtonClass =
  "inline-flex min-h-12 w-full items-center justify-center rounded-[6px] bg-ink px-4 text-body font-bold text-white " +
  "transition-colors duration-150 hover:bg-ink-hover disabled:opacity-60";

export const secondaryButtonClass =
  "inline-flex min-h-12 w-full items-center justify-center rounded-[6px] border border-line-strong bg-surface px-4 " +
  "text-body font-bold text-ink transition-colors duration-150 hover:border-ink hover:bg-surface-sunk";

export const textButtonClass =
  "inline-flex min-h-12 items-center px-2 text-body font-bold underline underline-offset-4 " +
  "decoration-2 transition-colors duration-150 hover:decoration-ink-muted";

export const cardClass = "rounded-[12px] bg-surface p-4 shadow-sm";

export const cardLinkClass =
  `${cardClass} border border-transparent transition-[border-color,box-shadow] duration-150 ` +
  "hover:border-line-strong hover:shadow-md";

/** Wraps freshly loaded content so it fades in instead of popping. */
export const fadeInClass = "motion-safe:animate-fade-in";
