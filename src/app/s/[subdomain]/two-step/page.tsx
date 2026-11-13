import { redirect } from "next/navigation";
import { Suspense } from "react";
import { FormSkeleton, Loading } from "@/components/skeleton";
import { cardClass } from "@/components/ui";
import { requireMember, schoolOrNotFound } from "../member";
import { SchoolShell } from "../school-shell";
import { SetUpTwoStep, VerifyTwoStep } from "./two-step-forms";

// Two-step verification (Stage 10): proprietors and school admins come here after their
// password, to enter the code from their authenticator app, or to set one up the first time.
export default function TwoStepPage(props: PageProps<"/s/[subdomain]/two-step">) {
  return (
    <Suspense
      fallback={
        <Loading label="Loading">
          <div className="h-16 bg-line motion-safe:animate-pulse" />
          <div className="mx-auto mt-10 w-full max-w-md px-4">
            <FormSkeleton fields={1} />
          </div>
        </Loading>
      }
    >
      <TwoStep params={props.params} searchParams={props.searchParams} />
    </Suspense>
  );
}

async function TwoStep({
  params,
  searchParams,
}: {
  params: Promise<{ subdomain: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { subdomain } = await params;
  const { lost, next } = await searchParams;
  const toPassword = next === "password";
  const school = await schoolOrNotFound(subdomain);
  const { me } = await requireMember(subdomain, { twoStepPage: true });
  if (me.two_step === "not_needed") redirect("/home");
  // "done" straight after setting up: the page refreshes once the first code is accepted, and
  // the backup codes must stay on screen, so the set-up form stays in place.

  const first = me.full_name.split(" ")[0];
  return (
    <SchoolShell
      school={school}
      me={me}
      title={me.two_step === "verify" ? "Enter your code" : me.two_step === "done" ? "Two-step sign-in" : "Set up two-step sign-in"}
    >
      <section className={`${cardClass} mx-auto w-full max-w-md p-6`}>
        {me.two_step === "verify" ? (
          <>
            <p className="text-body text-ink-muted">
              {first}, open your authenticator app and type the 6-digit code shown for {school.short_name}.
            </p>
            <VerifyTwoStep subdomain={subdomain} next={toPassword ? "password" : undefined} />
          </>
        ) : (
          <>
            <p className="text-body text-ink-muted">
              {me.two_step === "done"
                ? "Two-step sign-in is on."
                : lost
                ? "Your old phone can no longer sign you in. Set up two-step again on your new phone."
                : `Welcome, ${first}. Proprietors and school admins can see every child's records, so signing in takes two steps: your password, then a code from an app on your phone.`}
            </p>
            <SetUpTwoStep
              next={toPassword || me.must_change_password ? "/change-password" : "/home"}
              alreadyOn={me.two_step === "done"}
            />
          </>
        )}
      </section>
    </SchoolShell>
  );
}
