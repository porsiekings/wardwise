import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { FormSkeleton, Loading } from "@/components/skeleton";
import { textButtonClass } from "@/components/ui";
import { isPeopleManager, manageableRoles } from "@/lib/roles";
import { requireMember, schoolOrNotFound } from "../../member";
import { SchoolShell } from "../../school-shell";
import { AddPersonForm } from "./add-person-form";

export default function AddPersonPage(props: PageProps<"/s/[subdomain]/people/new">) {
  return (
    <Suspense
      fallback={
        <Loading label="Loading the form">
          <div className="h-28 bg-line motion-safe:animate-pulse" />
          <div className="mx-auto mt-10 w-full max-w-2xl px-4 sm:px-6">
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
    <SchoolShell school={school} me={me} current="people">
      <Link href="/people" className={`${textButtonClass} -ml-2 self-start font-normal`}>
        Back to people
      </Link>
      <h1 className="text-title font-bold">Add a person</h1>
      <p className="mt-2 text-body text-ink-muted">
        They&apos;ll get a temporary password, and choose their own the first time they sign in.
      </p>
      <AddPersonForm roles={manageableRoles(me.role)} />
    </SchoolShell>
  );
}
