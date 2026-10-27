import type { CSSProperties } from "react";
import Link from "next/link";
import { ActionButton } from "@/components/action-button";
import { containerClass, fadeInClass } from "@/components/ui";
import { isPeopleManager } from "@/lib/roles";
import type { PublicSchool } from "@/lib/schools";
import { signOut } from "./actions";
import type { Me } from "./member";

/** The school's own frame: its colour and name on top, then the page. */
export function SchoolShell({
  school,
  me,
  current,
  children,
}: {
  school: PublicSchool;
  me?: Me;
  current?: "home" | "students" | "classes" | "cards" | "my-class" | "people" | "website" | "audit";
  children: React.ReactNode;
}) {
  const brand = {
    "--color-brand": school.brand_color,
    "--color-brand-tint": school.tint_color,
  } as CSSProperties;

  const links = me
    ? [
        { key: "home", href: "/home", label: "Home" },
        ...(isPeopleManager(me.role)
          ? [
              { key: "students", href: "/students", label: "Students" },
              { key: "classes", href: "/classes", label: "Classes" },
              { key: "cards", href: "/cards", label: "ID cards" },
              { key: "people", href: "/people", label: "People" },
              { key: "website", href: "/website", label: "Website" },
              { key: "audit", href: "/audit", label: "Audit log" },
            ]
          : []),
        ...(me.role === "teacher" ? [{ key: "my-class", href: "/my-class", label: "My class" }] : []),
      ]
    : [];

  return (
    <div style={brand} className="flex flex-1 flex-col">
      <header className="on-brand bg-brand text-on-brand">
        <div className={`${containerClass} flex min-h-16 flex-wrap items-center justify-between gap-x-4`}>
          <p className="py-3 text-heading font-bold">{school.name}</p>
          {me && (
            <ActionButton
              action={signOut}
              label="Sign out"
              pendingLabel="Signing out…"
              className="inline-flex min-h-12 items-center text-body font-bold underline underline-offset-4"
            />
          )}
        </div>
        {links.length > 1 && (
          <nav aria-label="Main" className="border-t border-white/25">
            <ul className={`${containerClass} flex flex-wrap gap-x-2`}>
              {links.map((l) => (
                <li key={l.key}>
                  <Link
                    href={l.href}
                    aria-current={current === l.key ? "page" : undefined}
                    className={
                      "inline-flex min-h-12 items-center border-b-4 px-2 text-body font-bold transition-colors " +
                      (current === l.key ? "border-white" : "border-transparent hover:border-white/50")
                    }
                  >
                    {l.label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        )}
      </header>
      <main className={`${containerClass} ${fadeInClass} flex flex-1 flex-col py-6 sm:py-10`}>{children}</main>
    </div>
  );
}
