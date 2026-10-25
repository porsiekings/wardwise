import Link from "next/link";
import { Suspense } from "react";
import { Bone, Loading } from "@/components/skeleton";
import { cardLinkClass } from "@/components/ui";
import { isPeopleManager, roleDescription, roleLabel } from "@/lib/roles";
import { requireMember, schoolOrNotFound } from "../member";
import { SchoolShell } from "../school-shell";

// Each role's home. Their real tools arrive in later stages.
export default function HomePage(props: PageProps<"/s/[subdomain]/home">) {
  return (
    <Suspense fallback={<HomeSkeleton />}>
      <Home params={props.params} searchParams={props.searchParams} />
    </Suspense>
  );
}

async function Home({
  params,
  searchParams,
}: {
  params: Promise<{ subdomain: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [{ subdomain }, query] = await Promise.all([params, searchParams]);
  const school = await schoolOrNotFound(subdomain);
  const { supabase, me } = await requireMember(subdomain);
  // A parent sees their own children; a student sees themselves (names and classes only for now).
  const family =
    me.role === "parent" || me.role === "student"
      ? (((await supabase.rpc("my_family")).data as { student_id: string; full_name: string; class_label: string | null }[] | null) ?? [])
      : [];

  return (
    <SchoolShell school={school} me={me} current="home">
      {query.password === "changed" && (
        <p role="status" className="mb-6 rounded-[6px] bg-success-tint px-4 py-3 text-body text-success-ink">
          Your new password is saved.
        </p>
      )}
      <h1 className="text-title font-bold">Welcome, {me.full_name}</h1>
      <p className="mt-2 text-body text-ink-muted">
        Signed in as <strong className="text-ink">{roleLabel[me.role]}</strong> at {school.name}.
      </p>

      {/* The school's own tint. Only full-strength ink on it: every school's tint is checked against ink (4.5:1). */}
      <section className="mt-6 rounded-[12px] border border-line bg-brand-tint p-6 text-ink">
        <h2 className="text-heading font-bold">Your work in Wardwise</h2>
        <p className="mt-2 text-body">{roleDescription[me.role]}</p>
        <p className="mt-2 text-body">These tools will appear here as Wardwise grows.</p>
      </section>

      {(me.role === "parent" || me.role === "student") && (
        <section className="mt-6">
          <h2 className="text-heading font-bold">{me.role === "parent" ? "Your children" : "Your class"}</h2>
          {family.length === 0 ? (
            <p className="mt-3 rounded-[12px] bg-surface p-6 text-body">
              {me.role === "parent"
                ? "No children are linked to your account yet. Please contact the school office."
                : "Your record isn't ready yet. Please ask the school office."}
            </p>
          ) : (
            <ul className="mt-3 space-y-3">
              {family.map((c) => (
                <li key={c.student_id} className="rounded-[12px] bg-surface p-4 shadow-sm">
                  <span className="block text-body font-bold">{c.full_name}</span>
                  <span className="block text-body text-ink-muted">{c.class_label ?? "Class not set yet"}</span>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      {me.role === "teacher" && (
        <div className="mt-6 grid gap-3 sm:grid-cols-2">
          <Link href="/my-class" className={`${cardLinkClass} p-6`}>
            <span className="block text-heading font-bold">My class</span>
            <span className="mt-1 block text-body text-ink-muted">The students in the class you lead.</span>
          </Link>
        </div>
      )}

      {isPeopleManager(me.role) && (
        <div className="mt-6 grid gap-3 sm:grid-cols-2">
          <Link href="/students" className={`${cardLinkClass} p-6`}>
            <span className="block text-heading font-bold">Students</span>
            <span className="mt-1 block text-body text-ink-muted">Find, add or import students and their parents.</span>
          </Link>
          <Link href="/classes" className={`${cardLinkClass} p-6`}>
            <span className="block text-heading font-bold">Classes</span>
            <span className="mt-1 block text-body text-ink-muted">The school year, terms, classes and class teachers.</span>
          </Link>
          <Link href="/people" className={`${cardLinkClass} p-6`}>
            <span className="block text-heading font-bold">People</span>
            <span className="mt-1 block text-body text-ink-muted">Add staff, change roles, switch accounts off.</span>
          </Link>
          <Link href="/audit" className={`${cardLinkClass} p-6`}>
            <span className="block text-heading font-bold">Audit log</span>
            <span className="mt-1 block text-body text-ink-muted">Who did what, and when.</span>
          </Link>
        </div>
      )}
    </SchoolShell>
  );
}

function HomeSkeleton() {
  return (
    <Loading label="Loading your home page">
      <div className="h-28 bg-line motion-safe:animate-pulse" />
      <div className="mx-auto mt-10 w-full max-w-2xl px-4 sm:px-6">
        <Bone className="h-7 w-64" />
        <Bone className="mt-3 h-6 w-80 max-w-full" />
        <Bone className="mt-6 h-36 w-full rounded-[12px]" />
      </div>
    </Loading>
  );
}
