import { initials } from "@/lib/students";

// Small pieces shared by the student, parent and class pages.

/** The student's photo (a short-lived private link), or their initials on the school's tint. */
export function Avatar({ name, url, size = "md" }: { name: string; url?: string | null; size?: "md" | "lg" }) {
  const box = size === "lg" ? "h-24 w-24 text-title" : "h-12 w-12 text-body";
  if (url) {
    // A plain img: private links expire, so the image optimiser must not cache them.
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={url} alt="" width={96} height={96} className={`${box} shrink-0 rounded-full object-cover`} />;
  }
  return (
    <span
      aria-hidden
      className={`${box} inline-flex shrink-0 items-center justify-center rounded-full border border-line bg-brand-tint font-bold text-ink`}
    >
      {initials(name)}
    </span>
  );
}

/** The green "saved" line after an action, chosen by ?saved=... in the address. */
export function SavedNotice({ messages, saved }: { messages: Record<string, string>; saved: unknown }) {
  const message = typeof saved === "string" ? messages[saved] : undefined;
  if (!message) return null;
  return (
    <p role="status" className="mt-4 rounded-[6px] bg-success-tint px-4 py-3 text-body text-success-ink">
      {message}
    </p>
  );
}

/** The red box for a form-wide problem. */
export function FormProblem({ error }: { error?: string }) {
  if (!error) return null;
  return (
    <p role="alert" className="rounded-[6px] bg-danger-tint px-4 py-3 text-body font-bold text-danger-ink">
      {error}
    </p>
  );
}

/** A label and value pair inside a details card. */
export function Detail({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-caption text-ink-muted">{label}</dt>
      <dd className="text-body font-bold [overflow-wrap:anywhere]">{children}</dd>
    </div>
  );
}

const longDate = new Intl.DateTimeFormat("en-NG", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });

/** "2014-03-02" -> "2 March 2014". */
export const showDate = (iso: string | null) => (iso ? longDate.format(new Date(`${iso}T00:00:00Z`)) : "Not given");
