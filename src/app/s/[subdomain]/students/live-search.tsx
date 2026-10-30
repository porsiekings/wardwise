"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useTransition } from "react";
import { SearchIcon } from "@/components/icons";

/**
 * The search box on the Students page. The list updates as you type (after a short pause);
 * pressing Enter searches too, even before the page's code has started.
 */
export function LiveSearch({ id, defaultValue }: { id: string; defaultValue: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => (timer.current ? clearTimeout(timer.current) : undefined), []);

  function changed(input: HTMLInputElement) {
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      const params = new URLSearchParams();
      for (const [k, v] of new FormData(input.form!)) if (String(v)) params.set(k, String(v));
      start(() => router.replace(`/students${params.size ? `?${params}` : ""}`, { scroll: false }));
    }, 350);
  }

  return (
    <div className="relative">
      <SearchIcon className="pointer-events-none absolute left-4 top-1/2 h-6 w-6 -translate-y-1/2 text-ink-muted" />
      <input
        id={id}
        type="search"
        name="q"
        defaultValue={defaultValue}
        placeholder="Name, number or parent's phone"
        autoComplete="off"
        enterKeyHint="search"
        onChange={(e) => changed(e.currentTarget)}
        className="block min-h-[54px] w-full rounded-[18px] border-0 bg-white/95 pl-13 pr-4 text-body text-ink shadow-[0_10px_30px_-14px_rgb(0_0_0/0.45)] placeholder:text-ink-muted"
      />
      {pending && (
        <span className="absolute right-4 top-1/2 h-5 w-5 -translate-y-1/2 animate-spin rounded-full border-2 border-line border-t-brand motion-reduce:animate-none" aria-hidden />
      )}
      <span aria-live="polite" className="sr-only">
        {pending ? "Searching" : ""}
      </span>
    </div>
  );
}
