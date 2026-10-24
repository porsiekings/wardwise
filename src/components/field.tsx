import { errorClass, hintClass, labelClass } from "@/components/ui";

/** A labelled form field with an optional hint and a plain-English problem message. */
export function Field({
  label,
  hint,
  error,
  children,
}: {
  label: string;
  hint?: string;
  error?: string;
  children: React.ReactNode;
}) {
  return (
    <label className={labelClass}>
      {label}
      {children}
      {hint && <span className={hintClass}>{hint}</span>}
      {error && <span className={errorClass}>{error}</span>}
    </label>
  );
}

/** Shown once, straight after a temporary password is made. */
export function TemporaryPassword({ password, name }: { password: string; name?: string }) {
  return (
    <div role="status" className="rounded-[12px] border-2 border-success bg-success-tint p-4 text-success-ink">
      <p className="text-body font-bold">{name ? `Temporary password for ${name}` : "Temporary password"}</p>
      <p className="mt-2 break-all font-mono text-title font-bold tracking-wider">{password}</p>
      <p className="mt-2 text-body">
        Give it to them in person or by private message. They will choose their own password the first time
        they sign in. It won&apos;t be shown again.
      </p>
    </div>
  );
}
