import { Suspense } from "react";
import { FormSkeleton, Loading } from "@/components/skeleton";
import { cardClass } from "@/components/ui";
import { requireMember, schoolOrNotFound } from "../member";
import { SchoolShell } from "../school-shell";
import { ChangePasswordForm } from "./change-password-form";

export default function ChangePasswordPage(props: PageProps<"/s/[subdomain]/change-password">) {
  return (
    <Suspense
      fallback={
        <Loading label="Loading">
          <div className="h-16 bg-line motion-safe:animate-pulse" />
          <div className="mx-auto mt-10 w-full max-w-md px-4">
            <FormSkeleton fields={2} />
          </div>
        </Loading>
      }
    >
      <ChangePassword params={props.params} />
    </Suspense>
  );
}

async function ChangePassword({ params }: { params: Promise<{ subdomain: string }> }) {
  const { subdomain } = await params;
  const school = await schoolOrNotFound(subdomain);
  const { me } = await requireMember(subdomain, { passwordPage: true });

  return (
    <SchoolShell school={school} me={me}>
      <section className={`${cardClass} mx-auto w-full max-w-md p-6`}>
        <h1 className="text-title font-bold">Choose your password</h1>
        <p className="mt-2 text-body text-ink-muted">
          {me.must_change_password
            ? `Welcome, ${me.full_name}. Before you start, choose a password only you know.`
            : "Choose a new password only you know."}
        </p>
        <ChangePasswordForm subdomain={subdomain} />
      </section>
    </SchoolShell>
  );
}
