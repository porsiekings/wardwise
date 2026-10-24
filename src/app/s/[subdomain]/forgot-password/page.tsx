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
    <SchoolShell school={school}>
      <section className={`${cardClass} mx-auto w-full max-w-md p-6`}>
        <h1 className="text-title font-bold">Forgot your password?</h1>
        <p className="mt-2 text-body text-ink-muted">
          Enter the email address you sign in with and we&apos;ll send you a link to choose a new password.
        </p>
        <ForgotPasswordForm />
        <p className="mt-6 text-body text-ink-muted">
          Sign in with a phone number? Ask your school admin for a new temporary password.
        </p>
        <p className="mt-4 text-body">
          <Link href="/sign-in" className="font-bold underline underline-offset-4">
            Back to sign in
          </Link>
        </p>
      </section>
    </SchoolShell>
  );
}
