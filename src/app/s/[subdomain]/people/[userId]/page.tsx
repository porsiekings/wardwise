import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { Bone, FormSkeleton, Loading } from "@/components/skeleton";
import { cardClass, textButtonClass } from "@/components/ui";
import { formatPhone } from "@/lib/login-id";
import { isFamilyRole, isPeopleManager, manageableRoles, roleLabel, staffRolesFor } from "@/lib/roles";
import { requireMember, schoolOrNotFound } from "../../member";
import { SchoolShell } from "../../school-shell";
import { PERSON_COLUMNS, type Person } from "../people-data";
import { PersonControls } from "./person-controls";

const savedMessages: Record<string, string> = {
  role: "Their role is changed.",
  disabled: "Their account is switched off. They can no longer sign in or see anything.",
  active: "Their account is switched back on.",
};

export default function PersonPage(props: PageProps<"/s/[subdomain]/people/[userId]">) {
  return (
    <Suspense
      fallback={
        <Loading label="Loading their account">
          <div className="h-28 bg-line motion-safe:animate-pulse" />
          <div className="mx-auto mt-10 w-full max-w-2xl px-4 sm:px-6">
            <Bone className="h-7 w-56" />
            <Bone className="mt-3 h-6 w-72 max-w-full" />
            <FormSkeleton fields={1} />
          </div>
        </Loading>
      }
    >
      <PersonDetails params={props.params} searchParams={props.searchParams} />
    </Suspense>
  );
}

async function PersonDetails({
  params,
  searchParams,
}: {
  params: Promise<{ subdomain: string; userId: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [{ subdomain, userId }, query] = await Promise.all([params, searchParams]);
  const school = await schoolOrNotFound(subdomain);
  const { supabase, me } = await requireMember(subdomain);
  if (!isPeopleManager(me.role)) redirect("/home");

  // The access rules only find people at this person's own school.
  const { data } = await supabase.from("school_member").select(PERSON_COLUMNS).eq("user_id", userId).maybeSingle();
  const person = data as Person | null;
  if (!person) notFound();
  const roles = manageableRoles(me.role);
  const canManage = roles.includes(person.role) && person.user_id !== me.user_id;
  const saved = typeof query.saved === "string" ? savedMessages[query.saved] : undefined;

  return (
    <SchoolShell school={school} me={me} current="people">
      <Link href="/people" className={`${textButtonClass} -ml-2 self-start font-normal`}>
        Back to people
      </Link>
      <h1 className="text-title font-bold">{person.full_name}</h1>
      {saved && (
        <p role="status" className="mt-4 rounded-[6px] bg-success-tint px-4 py-3 text-body text-success-ink">
          {saved}
        </p>
      )}
      <dl className={`${cardClass} mt-4 grid gap-3 sm:grid-cols-2`}>
        <div>
          <dt className="text-caption text-ink-muted">Role</dt>
          <dd className="text-body font-bold">{roleLabel[person.role]}</dd>
        </div>
        <div>
          <dt className="text-caption text-ink-muted">Signs in with</dt>
          <dd className="text-body font-bold [overflow-wrap:anywhere]">
            {person.email ?? (person.phone ? formatPhone(person.phone) : "")}
          </dd>
        </div>
        <div>
          <dt className="text-caption text-ink-muted">Account</dt>
          <dd className="text-body font-bold">
            {person.status === "disabled" ? "Switched off" : person.must_change_password ? "Not signed in yet" : "Active"}
          </dd>
        </div>
      </dl>

      {canManage ? (
        // A parent's or student's role never changes; their record is on the Students pages.
        <PersonControls person={person} roles={isFamilyRole(person.role) ? [] : staffRolesFor(me.role)} />
      ) : (
        <p className="mt-6 text-body text-ink-muted">
          {person.user_id === me.user_id
            ? "This is your own account."
            : "Only the proprietor can change this account."}
        </p>
      )}
    </SchoolShell>
  );
}
