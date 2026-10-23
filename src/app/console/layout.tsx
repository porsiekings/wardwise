import type { Metadata } from "next";
import Link from "next/link";
import { containerClass } from "@/components/ui";

export const metadata: Metadata = {
  title: "Wardwise console",
  robots: { index: false, follow: false },
};

export default function ConsoleLayout({ children }: LayoutProps<"/console">) {
  return (
    <div className="flex flex-1 flex-col">
      <header className="on-brand bg-ink text-white">
        <div className={containerClass}>
          <Link href="/" className="inline-flex min-h-14 items-center text-heading font-bold">
            Wardwise console
          </Link>
        </div>
      </header>
      <main className={`${containerClass} flex flex-1 flex-col py-6 sm:py-10`}>{children}</main>
    </div>
  );
}
