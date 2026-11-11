import { cardClass } from "@/components/ui";
import { handleRefusal, ownerClient } from "../../owner";

// A school's usage, for the platform owner (DECISIONS, 23 October): counts only, never names.
// Every look is written to the console log by console_school_usage().

type Usage = { students: number; working_cards: number; scans_this_month: number; messages_this_month: number; staff: number };

export async function UsageSection({ schoolId }: { schoolId: string }) {
  const supabase = await ownerClient();
  const { data, error } = await supabase.rpc("console_school_usage", { p_school_id: schoolId });
  handleRefusal(error);
  const u = (data as Usage[] | null)?.[0];
  if (!u) return null;
  const items: [string, number][] = [
    ["Students at school", u.students],
    ["Working ID cards", u.working_cards],
    ["Gate scans this month", u.scans_this_month],
    ["Parent messages this month (practice)", u.messages_this_month],
    ["Staff accounts", u.staff],
  ];
  return (
    <section className={`${cardClass} mt-8`} aria-labelledby="usage-title">
      <h2 id="usage-title" className="text-heading font-bold">
        Usage
      </h2>
      <p className="mt-1 text-caption text-ink-muted">Counts only. Looking at this is recorded in the console log.</p>
      <dl className="mt-4 grid grid-cols-2 gap-4 sm:grid-cols-3">
        {items.map(([label, n]) => (
          <div key={label}>
            <dt className="text-caption text-ink-muted">{label}</dt>
            <dd className="text-title font-bold">{n.toLocaleString("en-NG")}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
