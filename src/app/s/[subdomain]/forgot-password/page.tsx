import Link from "next/link";
import { Suspense } from "react";
import { Bone, Loading } from "@/components/skeleton";
import { cardClass } from "@/components/ui";
import { schoolOrNotFound } from "../member";
import { SchoolShell } from "../school-shell";
import { ForgotPasswordForm } from "./forgot-password-form";

export default function ForgotPasswordPage(props: PageProps<"/s/[subdomain]/forgot-password">) {
  return (
    <Suspense
      fallback={
        <Loading label="Loading">
          <div className="h-16 bg-line motion-safe:animate-pulse" />
          <div className="mx-auto mt-10 w-full max-w-md px-4">
            <Bone className="h-72 w-full rounded-[12px]" />
          </div>
        </Loading>
      }
    >
      <ForgotPassword params={props.params} />
    </Suspense>
  );
}

async function ForgotPassword({ params }: { params: Promise<{ subdomain: string }> }) {
  const { subdomain } = await params;
  const school = await schoolOrNotFound(subdomain);

  return (
    <SchoolShell school={school} title="Forgot your password?" back={{ href: "/sign-in", label: "Back to sign in" }}>
      <section className={`${cardClass} mx-auto w-full max-w-md p-6`}>
        <p className="text-body text-ink-muted">We&apos;ll email you a link to choose a new password.</p>
        <ForgotPasswordForm />
        <p className="mt-6 rounded-[16px] bg-surface-sunk px-4 py-3 text-caption text-ink-muted">
          Sign in with a phone number? Ask your school admin for a new temporary password.
        </p>
        <p className="mt-3 text-center">
          <Link href="/sign-in" className="inline-flex min-h-12 items-center rounded-[12px] px-3 font-bold text-brand hover:bg-surface-sunk">
            Back to sign in
          </Link>
        </p>
      </section>
    </SchoolShell>
  );
}
