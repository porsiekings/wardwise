import { initials } from "@/lib/students";

// Small pieces shared by the student, parent and class pages.

const TONES = ["bg-brand-tint text-brand", "bg-gold-tint text-gold-ink", "bg-blue-tint text-blue-ink", "bg-red-tint text-red-ink"];

/** The student's photo (a short-lived private link), or their initials on a soft house colour. */
export function Avatar({
  name,
  url,
  size = "md",
  tone = 0,
}: {
  name: string;
  url?: string | null;
  size?: "md" | "lg";
  tone?: number;
}) {
  const box = size === "lg" ? "h-24 w-24 text-[30px] rounded-[26px]" : "h-12 w-12 text-[15px] rounded-[16px]";
  if (url) {
    // A plain img: private links expire, so the image optimiser must not cache them.
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={url} alt="" width={96} height={96} className={`${box} shrink-0 object-cover`} />;
  }
  return (
    <span aria-hidden className={`${box} inline-flex shrink-0 items-center justify-center font-display ${TONES[tone % TONES.length]}`}>
      {initials(name)}
    </span>
  );
}

/** The red box for a form-wide problem. */
export function FormProblem({ error }: { error?: string }) {
  if (!error) return null;
  return (
    <p role="alert" className="rounded-[16px] bg-danger-tint px-4 py-3 text-body font-bold text-danger-ink">
      {error}
    </p>
  );
}

const longDate = new Intl.DateTimeFormat("en-NG", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });

/** "2014-03-02" -> "2 March 2014". */
export const showDate = (iso: string | null) => (iso ? longDate.format(new Date(`${iso}T00:00:00Z`)) : "Not given");
