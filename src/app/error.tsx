"use client";

import { useEffect } from "react";
import { primaryButtonClass } from "@/components/ui";

// Shown instead of a broken page when something unexpected goes wrong.
export default function ErrorPage({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <main className="flex flex-1 flex-col items-center justify-center px-4 py-8">
      <section role="alert" className="w-full max-w-md rounded-[12px] bg-surface p-6 shadow-sm">
        <h1 className="text-title font-bold">Something went wrong</h1>
        <p className="mt-3 text-body text-ink-muted">
          This page couldn&apos;t load. Check your internet connection, then try again. Nothing you saved has
          been lost.
        </p>
        <button type="button" onClick={() => retry()} className={`${primaryButtonClass} mt-6`}>
          Try again
        </button>
      </section>
    </main>
  );
}
