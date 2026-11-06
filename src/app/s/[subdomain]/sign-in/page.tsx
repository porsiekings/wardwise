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
    <SchoolShell school={school} title="Welcome back" subtitle={`Sign in to ${school.short_name} on Wardwise.`}>
      <section className={`${cardClass} mx-auto w-full max-w-md p-6`}>
        <h2 className="text-[21px] font-bold">Sign in</h2>
        <p className="mt-1 text-body text-ink-muted">For staff, parents and students.</p>
        {query.link === "expired" && (
          <p role="alert" className="mt-4 rounded-[12px] bg-warning-tint px-4 py-3 text-body text-warning-ink">
            That link has expired or was already used. Ask for a new one with “Forgot your password?” below.
          </p>
        )}
        {query.reset === "done" && (
          <p role="status" className="mt-4 rounded-[12px] bg-success-tint px-4 py-3 text-body text-success-ink">
            Your new password is saved. Sign in with it now.
          </p>
        )}
        {query.idle === "1" && (
          <p role="status" className="mt-4 rounded-[12px] bg-surface-sunk px-4 py-3 text-body">
            You were signed out after 30 minutes without a scan, so nobody else can use this phone as you.
          </p>
        )}
        <SignInForm subdomain={subdomain} />
        <p className="mt-4 text-center">
          <Link href="/forgot-password" className="inline-flex min-h-12 items-center rounded-[12px] px-3 font-bold text-brand hover:bg-surface-sunk">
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
