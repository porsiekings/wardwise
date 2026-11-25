import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { EmptyState, Pill, Row, RowList, SectionTitle, toneClass, type Tone } from "@/components/app";
import { PeopleIcon, PlusIcon } from "@/components/icons";
import { Bone, Loading } from "@/components/skeleton";
import { cardClass, primaryButtonClass } from "@/components/ui";
import { formatPhone } from "@/lib/login-id";
import { isPeopleManager, manageableRoles, roleLabel, type Role } from "@/lib/roles";
import { initials } from "@/lib/students";
import { signStaffPhotos } from "@/lib/supabase/admin";
import { requireMember, schoolOrNotFound } from "../member";
import { heroButtonClass, SchoolShell } from "../school-shell";
import { byRoleThenName, PERSON_COLUMNS, type Person } from "./people-data";

export default function PeoplePage(props: PageProps<"/s/[subdomain]/people">) {
  return (
    <Suspense
      fallback={
        <Loading label="Loading people">
          <div className="app-hero h-48" />
          <div className="mx-auto -mt-16 w-full max-w-3xl px-4 sm:px-6 lg:px-10">
            <Bone className="h-96 w-full rounded-[24px]" />
          </div>
        </Loading>
      }
    >
      <People params={props.params} />
    </Suspense>
  );
}

const GROUPS: { label: string; roles: Role[]; tone: Tone }[] = [
  { label: "Office", roles: ["proprietor", "school_admin"], tone: "brand" },
  { label: "Staff", roles: ["teacher", "gate_officer"], tone: "blue" },
  { label: "Parents and students", roles: ["parent", "student"], tone: "gold" },
];

async function People({ params }: { params: Promise<{ subdomain: string }> }) {
  const { subdomain } = await params;
  const school = await schoolOrNotFound(subdomain);
  const { supabase, me } = await requireMember(subdomain);
  if (!isPeopleManager(me.role)) redirect("/home");

  // The access rules only return people at this person's own school.
  const { data, error } = await supabase.from("school_member").select(PERSON_COLUMNS);
  const people = ((data as Person[] | null) ?? []).sort(byRoleThenName);
  const canManage = new Set(manageableRoles(me.role));
  // Short-lived links to the staff photos the access rules just returned (this school only).
  const photos = await signStaffPhotos(people.map((p) => p.photo_path ?? ""));

  return (
    <SchoolShell
      school={school}
      me={me}
      current="people"
      title="People"
      subtitle={`Everyone who can sign in to ${school.short_name}'s Wardwise.`}
      actions={
        <Link href="/people/new" className={heroButtonClass}>
          <PlusIcon className="h-5 w-5" />
          Add a person
        </Link>
      }
    >
      {error ? (
        <p role="alert" className={`${cardClass} font-bold text-danger-ink`}>
          People could not be loaded. Check your internet connection and refresh the page.
        </p>
      ) : people.length <= 1 ? (
        <div className={cardClass}>
          <EmptyState
            title="It's just you so far"
            icon={<PeopleIcon />}
            action={
              <Link href="/people/new" className={primaryButtonClass}>
                Add a person
              </Link>
            }
          >
            Give your staff their own accounts.
          </EmptyState>
        </div>
      ) : (
        GROUPS.map((g, gi) => {
          const list = people.filter((p) => g.roles.includes(p.role));
          if (!list.length) return null;
          return (
            <section key={g.label}>
              {gi > 0 ? <SectionTitle>{g.label}</SectionTitle> : <h2 className="sr-only">{g.label}</h2>}
              <RowList>
                {list.map((p) => (
                  <Row
                    key={p.user_id}
                    href={canManage.has(p.role) && p.user_id !== me.user_id ? `/people/${p.user_id}` : undefined}
                    lead={
                      p.photo_path && photos[p.photo_path] ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={photos[p.photo_path]} alt="" width={44} height={44} className="h-11 w-11 shrink-0 rounded-[14px] object-cover" />
                      ) : (
                        <span className={`grid h-11 w-11 shrink-0 place-items-center rounded-[14px] font-display text-[14px] ${toneClass(g.tone)}`} aria-hidden>
                          {initials(p.full_name)}
                        </span>
                      )
                    }
                    title={
                      <>
                        {p.full_name}
                        {p.user_id === me.user_id && <span className="font-normal text-ink-muted"> (you)</span>}
                      </>
                    }
                    detail={`${roleLabel[p.role]} · ${p.email ?? (p.phone ? formatPhone(p.phone) : "")}`}
                    trail={
                      p.status === "disabled" ? (
                        <Pill tone="red">Switched off</Pill>
                      ) : p.must_change_password ? (
                        <Pill tone="gold">Not signed in yet</Pill>
                      ) : undefined
                    }
                  />
                ))}
              </RowList>
            </section>
          );
        })
      )}
    </SchoolShell>
  );
}
