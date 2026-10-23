import { SignInForm } from "./sign-in-form";

export default function SignInPage() {
  return (
    <section className="rounded-[12px] bg-surface p-6 shadow-sm">
      <h1 className="text-title font-bold">Sign in</h1>
      <p className="mt-2 text-body text-ink-muted">For the Wardwise platform owner only.</p>
      <SignInForm />
    </section>
  );
}
