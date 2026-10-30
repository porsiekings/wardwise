import { redirect } from "next/navigation";
import { Suspense } from "react";
import { FormSkeleton, Loading } from "@/components/skeleton";
import { cardClass } from "@/components/ui";
import { isPeopleManager, staffRolesFor } from "@/lib/roles";
import { requireMember, schoolOrNotFound } from "../../member";
import { SchoolShell } from "../../school-shell";
import { AddPersonForm } from "./add-person-form";

export default function AddPersonPage(props: PageProps<"/s/[subdomain]/people/new">) {
  return (
    <Suspense
      fallback={
        <Loading label="Loading the form">
          <div className="app-hero h-48" />
          <div className="mx-auto -mt-16 w-full max-w-3xl px-4 sm:px-6 lg:px-10">
            <FormSkeleton fields={3} />
          </div>
        </Loading>
      }
    >
      <AddPerson params={props.params} />
    </Suspense>
  );
}

async function AddPerson({ params }: { params: Promise<{ subdomain: string }> }) {
  const { subdomain } = await params;
  const school = await schoolOrNotFound(subdomain);
  const { me } = await requireMember(subdomain);
  if (!isPeopleManager(me.role)) redirect("/home");

  return (
    <SchoolShell school={school} me={me} current="people" title="Add a person" back={{ href: "/people", label: "Back to people" }} subtitle={<>They&apos;ll get a temporary password, and choose their own the first time they sign in.</>}>
      <div className={cardClass}>
        <AddPersonForm roles={staffRolesFor(me.role)} />
      </div>
    </SchoolShell>
  );
}
