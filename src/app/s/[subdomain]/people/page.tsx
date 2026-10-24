import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { Bone, CardListSkeleton, Loading } from "@/components/skeleton";
import { cardLinkClass, primaryButtonClass } from "@/components/ui";
import { formatPhone } from "@/lib/login-id";
import { isPeopleManager, manageableRoles, roleLabel } from "@/lib/roles";
import { requireMember, schoolOrNotFound } from "../member";
import { SchoolShell } from "../school-shell";
import { byRoleThenName, PERSON_COLUMNS, type Person } from "./people-data";

export default function PeoplePage(props: PageProps<"/s/[subdomain]/people">) {
  return (
    <Suspense
      fallback={
        <Loading label="Loading people">
          <div className="h-28 bg-line motion-safe:animate-pulse" />
          <div className="mx-auto mt-10 w-full max-w-2xl px-4 sm:px-6">
            <Bone className="h-7 w-32" />
            <Bone className="mt-4 h-12 w-full sm:w-56" />
            <CardListSkeleton count={4} cardHeight="h-[76px]" />
          </div>
        </Loading>
      }
    >
      <People params={props.params} />
    </Suspense>
  );
}

async function People({ params }: { params: Promise<{ subdomain: string }> }) {
  const { subdomain } = await params;
  const school = await schoolOrNotFound(subdomain);
  const { supabase, me } = await requireMember(subdomain);
  if (!isPeopleManager(me.role)) redirect("/home");

  // The access rules only return people at this person's own school.
  const { data, error } = await supabase.from("school_member").select(PERSON_COLUMNS);
  const people = ((data as Person[] | null) ?? []).sort(byRoleThenName);
  const canManage = new Set(manageableRoles(me.role));

  return (
    <SchoolShell school={school} me={me} current="people">
      <h1 className="text-title font-bold">People</h1>
      <p className="mt-2 text-body text-ink-muted">Everyone who can sign in to {school.short_name}&apos;s Wardwise.</p>
      <Link href="/people/new" className={`${primaryButtonClass} mt-4 sm:w-auto`}>
        Add a person
      </Link>

      {error ? (
        <p role="alert" className="mt-6 rounded-[6px] bg-danger-tint px-4 py-3 text-body text-danger-ink">
          People could not be loaded. Check your internet connection and refresh the page.
        </p>
      ) : people.length <= 1 ? (
        <p className="mt-6 rounded-[12px] bg-surface p-6 text-body">
          It&apos;s just you so far. Choose <strong>Add a person</strong> to give your staff their accounts.
        </p>
      ) : null}

      {!error && (
        <ul className="mt-6 space-y-3">
          {people.map((p) => {
            const content = (
              <>
                <span className="min-w-0 flex-1">
                  <span className="block text-body font-bold">
                    {p.full_name}
                    {p.user_id === me.user_id && <span className="font-normal text-ink-muted"> (you)</span>}
                  </span>
                  <span className="block text-caption text-ink-muted [overflow-wrap:anywhere]">
                    {roleLabel[p.role]} · {p.email ?? (p.phone ? formatPhone(p.phone) : "")}
                  </span>
                </span>
                {p.status === "disabled" && (
                  <span className="rounded-[6px] bg-danger-tint px-2 text-caption font-bold text-danger-ink">Switched off</span>
                )}
                {p.status === "active" && p.must_change_password && (
                  <span className="rounded-[6px] bg-warning-tint px-2 text-caption font-bold text-warning-ink">
                    Not signed in yet
                  </span>
                )}
              </>
            );
            return (
              <li key={p.user_id}>
                {canManage.has(p.role) ? (
                  <Link href={`/people/${p.user_id}`} className={`${cardLinkClass} flex items-center gap-3`}>
                    {content}
                  </Link>
                ) : (
                  <div className="flex items-center gap-3 rounded-[12px] bg-surface p-4 shadow-sm">{content}</div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </SchoolShell>
  );
}
