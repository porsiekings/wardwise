import { Toast } from "@/components/app-client";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { Bone, FormSkeleton, Loading } from "@/components/skeleton";
import { cardClass } from "@/components/ui";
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
  two_step: "Their two-step sign-in is reset. They'll set it up again next time they sign in.",
};

export default function PersonPage(props: PageProps<"/s/[subdomain]/people/[userId]">) {
  return (
    <Suspense
      fallback={
        <Loading label="Loading their account">
          <div className="app-hero h-48" />
          <div className="mx-auto -mt-16 w-full max-w-3xl px-4 sm:px-6 lg:px-10">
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
  // Stage 10: proprietors and school admins sign in in two steps.
  const usesTwoStep = person.role === "proprietor" || person.role === "school_admin";
  const { data: twoStepOn } = usesTwoStep
    ? await supabase.rpc("people_two_step_status", { p_user_id: person.user_id })
    : { data: false };

  return (
    <SchoolShell school={school} me={me} current="people" title={`${person.full_name}`} back={{ href: "/people", label: "Back to people" }}>
      {saved && <Toast message={saved} />}
      <dl className={`${cardClass} grid gap-3 sm:grid-cols-2`}>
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
        {usesTwoStep && (
          <div>
            <dt className="text-caption text-ink-muted">Two-step sign-in</dt>
            <dd className="text-body font-bold">{twoStepOn ? "On" : "Not set up yet"}</dd>
          </div>
        )}
      </dl>

      {canManage ? (
        // A parent's or student's role never changes; their record is on the Students pages.
        <PersonControls
          person={person}
          roles={isFamilyRole(person.role) ? [] : staffRolesFor(me.role)}
          twoStepOn={twoStepOn === true}
        />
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
