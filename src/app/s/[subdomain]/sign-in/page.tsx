import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { Bone, Loading } from "@/components/skeleton";
import { cardClass } from "@/components/ui";
import { currentMember, schoolOrNotFound } from "../member";
import { SchoolShell } from "../school-shell";
import { SignInForm } from "./sign-in-form";

export default function SignInPage(props: PageProps<"/s/[subdomain]/sign-in">) {
  return (
    <Suspense fallback={<SignInSkeleton />}>
      <SignIn params={props.params} searchParams={props.searchParams} />
    </Suspense>
  );
}

async function SignIn({
  params,
  searchParams,
}: {
  params: Promise<{ subdomain: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [{ subdomain }, query] = await Promise.all([params, searchParams]);
  const school = await schoolOrNotFound(subdomain);
  const { me } = await currentMember(subdomain);
  if (me) redirect("/home");

  return (
    <SchoolShell school={school}>
      <section className={`${cardClass} mx-auto w-full max-w-md p-6`}>
        <h1 className="text-title font-bold">Sign in</h1>
        <p className="mt-2 text-body text-ink-muted">For {school.short_name} staff.</p>
        {query.link === "expired" && (
          <p role="alert" className="mt-4 rounded-[6px] bg-warning-tint px-4 py-3 text-body text-warning-ink">
            That link has expired or was already used. Ask for a new one with “Forgot your password?” below.
          </p>
        )}
        <SignInForm subdomain={subdomain} />
        <p className="mt-6 text-body">
          <Link href="/forgot-password" className="font-bold underline underline-offset-4">
            Forgot your password?
          </Link>
        </p>
      </section>
    </SchoolShell>
  );
}

function SignInSkeleton() {
  return (
    <Loading label="Loading the sign-in page">
      <div className="h-16 bg-line motion-safe:animate-pulse" />
      <div className="mx-auto mt-10 w-full max-w-md px-4">
        <Bone className="h-80 w-full rounded-[12px]" />
      </div>
    </Loading>
  );
}
