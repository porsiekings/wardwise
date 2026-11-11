"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useId, useRef, useState } from "react";

// The moving parts of the signed-in app (Option E): sheets that slide up, tabs, and a
// confirmation that drops in. All of them respect "reduce motion".

/**
 * A button that opens a sheet sliding up from the bottom (a centred panel on laptops).
 * Built on the browser's own dialog, so the keyboard, Escape and screen readers work.
 * It closes by itself when the page moves on after its form is saved.
 */
export function Sheet({
  label,
  title,
  description,
  triggerClass,
  icon,
  children,
  defaultOpen = false,
}: {
  label: string;
  title: string;
  description?: string;
  triggerClass: string;
  icon?: React.ReactNode;
  children: React.ReactNode;
  defaultOpen?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const params = useSearchParams();
  const query = params.toString();
  // The query the sheet was opened under; only a change from it (a save) closes the sheet.
  const shownFor = useRef(query);

  useEffect(() => {
    if (defaultOpen) ref.current?.showModal();
  }, [defaultOpen]);
  // Saving moves the page on (a new ?saved=...): the sheet's job is done.
  useEffect(() => {
    if (shownFor.current === query) return;
    shownFor.current = query;
    ref.current?.close();
  }, [query]);

  return (
    <>
      <button
        type="button"
        className={triggerClass}
        onClick={() => ref.current?.showModal()}
      >
        {icon}
        {label}
      </button>
      <dialog
        ref={ref}
        aria-labelledby={titleId}
        onClick={(e) => {
          if (e.target === e.currentTarget) e.currentTarget.close();
        }}
        className="app-sheet"
      >
        <div
          className="mx-auto mb-4 h-1.5 w-11 rounded-full bg-line sm:hidden"
          aria-hidden
        />
        <div className="flex items-start justify-between gap-3">
          <h2 id={titleId} className="text-[21px] font-bold leading-tight">
            {title}
          </h2>
          <button
            type="button"
            onClick={() => ref.current?.close()}
            aria-label="Close"
            className="-mr-2 -mt-2 grid h-12 w-12 shrink-0 place-items-center rounded-full text-ink-muted hover:bg-surface-sunk"
          >
            <svg
              viewBox="0 0 24 24"
              className="h-6 w-6"
              fill="none"
              stroke="currentColor"
              strokeWidth={2.2}
              aria-hidden
            >
              <path d="M6 6l12 12M18 6L6 18" />
            </svg>
          </button>
        </div>
        {description && (
          <p className="mt-1 text-body text-ink-muted">{description}</p>
        )}
        <div className="mt-4">{children}</div>
      </dialog>
    </>
  );
}

/** Tabs with a sliding highlight (Details, Parents, ID card). Every panel is in the page; only one shows. */
export function Tabs({
  tabs,
  initial,
  label,
}: {
  tabs: { key: string; label: string; content: React.ReactNode }[];
  initial?: string;
  label: string;
}) {
  const id = useId();
  const [active, setActive] = useState(
    Math.max(
      0,
      tabs.findIndex((t) => t.key === initial),
    ),
  );
  const buttons = useRef<(HTMLButtonElement | null)[]>([]);

  // The chosen tab is in view in a scrolling tab bar (centred, without moving the page).
  useEffect(() => {
    const button = buttons.current[active];
    const strip = button?.parentElement?.parentElement;
    if (!button || !strip || strip.scrollWidth <= strip.clientWidth) return;
    strip.scrollLeft = button.offsetLeft - (strip.clientWidth - button.offsetWidth) / 2;
  }, [active]);

  function keys(e: React.KeyboardEvent) {
    const move = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
    if (!move) return;
    const next = (active + move + tabs.length) % tabs.length;
    setActive(next);
    buttons.current[next]?.focus();
    buttons.current[next]?.scrollIntoView({
      block: "nearest",
      inline: "nearest",
    });
  }

  return (
    <div>
      {/* On narrow phones, four tabs scroll sideways rather than squeezing their names. */}
      <div className="-mx-1 overflow-x-auto px-1 [scrollbar-width:none]">
        <div
          role="tablist"
          aria-label={label}
          onKeyDown={keys}
          className="relative grid w-max min-w-full rounded-[16px] bg-surface-sunk p-1"
          style={{
            gridTemplateColumns: `repeat(${tabs.length}, minmax(6rem, 1fr))`,
          }}
        >
          <span
            aria-hidden
            className="absolute bottom-1 left-1 top-1 rounded-[12px] bg-surface shadow-[0_2px_8px_-2px_rgb(16_24_40/0.2)] transition-transform duration-300 ease-out"
            style={{
              width: `calc((100% - 8px) / ${tabs.length})`,
              transform: `translateX(${active * 100}%)`,
            }}
          />
          {tabs.map((t, i) => (
            <button
              key={t.key}
              ref={(el) => {
                buttons.current[i] = el;
              }}
              role="tab"
              id={`${id}-${t.key}`}
              aria-selected={i === active}
              aria-controls={`${id}-${t.key}-panel`}
              tabIndex={i === active ? 0 : -1}
              onClick={(e) => {
                setActive(i);
                e.currentTarget.scrollIntoView({
                  block: "nearest",
                  inline: "nearest",
                });
              }}
              className={`relative z-10 min-h-12 rounded-[12px] px-2 font-bold transition-colors ${
                i === active ? "text-ink" : "text-ink-muted hover:text-ink"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>
      {tabs.map((t, i) => (
        <div
          key={t.key}
          role="tabpanel"
          id={`${id}-${t.key}-panel`}
          aria-labelledby={`${id}-${t.key}`}
          hidden={i !== active}
          className="pt-4 motion-safe:animate-fade-in"
        >
          {t.content}
        </div>
      ))}
    </div>
  );
}

/** A confirmation that drops in from the top and fades after a few seconds. */
export function Toast({ message }: { message: string }) {
  // A new message starts afresh.
  return <ToastMessage key={message} message={message} />;
}

function ToastMessage({ message }: { message: string }) {
  const [shown, setShown] = useState(true);
  useEffect(() => {
    const t = setTimeout(() => setShown(false), 6000);
    return () => clearTimeout(t);
  }, []);
  return (
    <div
      role="status"
      className={`fixed left-1/2 top-[calc(16px+env(safe-area-inset-top))] z-[60] flex w-max max-w-[calc(100%-32px)] -translate-x-1/2 items-center gap-3 rounded-[18px] bg-ink px-4 py-3 font-bold text-white shadow-lift transition-[transform,opacity] duration-300 ${
        shown
          ? "translate-y-0 opacity-100 motion-safe:animate-toast-in"
          : "pointer-events-none -translate-y-[140%] opacity-0"
      }`}
    >
      <span
        className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-[#22c55e]"
        aria-hidden
      >
        <svg
          viewBox="0 0 24 24"
          className="h-4 w-4"
          fill="none"
          stroke="white"
          strokeWidth={3}
        >
          <path d="M5 12l5 5 9-10" />
        </svg>
      </span>
      {message}
    </div>
  );
}

/** A number that counts up when it first appears. */
export function CountUp({ value }: { value: number }) {
  const [shown, setShown] = useState(value);
  useEffect(() => {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches || value === 0)
      return;
    let frame = 0;
    const start = performance.now();
    const step = (t: number) => {
      const k = Math.min(1, (t - start) / 900);
      setShown(Math.round(value * (1 - Math.pow(1 - k, 3))));
      if (k < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [value]);
  return <>{shown}</>;
}

/**
 * Keeps a dashboard fresh: re-reads the page every `seconds` while it's open and in view, and
 * straight away when the person comes back to the tab. Hidden tabs don't use any data.
 */
export function LiveRefresh({ seconds = 30 }: { seconds?: number }) {
  const router = useRouter();
  useEffect(() => {
    const tick = () => {
      if (document.visibilityState === "visible") router.refresh();
    };
    const timer = setInterval(tick, seconds * 1000);
    document.addEventListener("visibilitychange", tick);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", tick);
    };
  }, [router, seconds]);
  return (
    <span className="inline-flex min-h-11 items-center gap-2 text-caption font-bold">
      <span aria-hidden className="h-2 w-2 rounded-full bg-[#4ade80] motion-safe:animate-pulse" />
      Live
    </span>
  );
}
