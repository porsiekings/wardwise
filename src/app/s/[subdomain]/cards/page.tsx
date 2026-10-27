import Link from "next/link";
import { Suspense } from "react";
import { ActionButton } from "@/components/action-button";
import { Bone, Loading } from "@/components/skeleton";
import { cardClass, inputClass, primaryButtonClass } from "@/components/ui";
import { classLabel } from "@/lib/students";
import { SchoolShell } from "../school-shell";
import { issueMissingCards } from "../students/actions";
import { currentClasses, requireRecordsManager } from "../students/records";

type Summary = { students: number; with_card: number; without_card: number; not_printed: number };

const PRINT_PROBLEMS: Record<string, string> = {
  none: "There were no working cards to print for that choice.",
  failed: "The cards couldn't be prepared. Check your internet connection and try again.",
};

export default function CardsPage(props: PageProps<"/s/[subdomain]/cards">) {
  return (
    <Suspense
      fallback={
        <Loading label="Loading ID cards">
          <div className="h-28 bg-line motion-safe:animate-pulse" />
          <div className="mx-auto mt-10 w-full max-w-2xl px-4 sm:px-6">
            <Bone className="h-7 w-32" />
            <Bone className="mt-6 h-28 w-full rounded-[12px]" />
            <Bone className="mt-6 h-72 w-full rounded-[12px]" />
          </div>
        </Loading>
      }
    >
      <Cards params={props.params} searchParams={props.searchParams} />
    </Suspense>
  );
}

const plural = (n: number, one: string, many: string) => (n === 1 ? `1 ${one}` : `${n} ${many}`);

async function Cards({
  params,
  searchParams,
}: {
  params: Promise<{ subdomain: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [{ subdomain }, query] = await Promise.all([params, searchParams]);
  const { supabase, me, school } = await requireRecordsManager(subdomain);
  const [{ data }, { classes }] = await Promise.all([supabase.rpc("cards_summary"), currentClasses(supabase)]);
  const sum = (data as Summary[] | null)?.[0] ?? { students: 0, with_card: 0, without_card: 0, not_printed: 0 };
  const made = typeof query.made === "string" ? Number(query.made) : null;
  const problem = typeof query.print === "string" ? PRINT_PROBLEMS[query.print] : undefined;

  return (
    <SchoolShell school={school} me={me} current="cards">
      <h1 className="text-title font-bold">ID cards</h1>
      <p className="mt-2 text-body text-ink-muted">
        Each card&apos;s QR code holds a secret random code, never the student&apos;s number. A lost card can be blocked at
        once from the student&apos;s record.
      </p>
      {made !== null && (
        <p role="status" className="mt-4 rounded-[6px] bg-success-tint px-4 py-3 text-body text-success-ink">
          {made === 0 ? "Every student already has a card." : `${plural(made, "card", "cards")} made. They're ready to print.`}
        </p>
      )}
      {problem && (
        <p role="alert" className="mt-4 rounded-[6px] bg-danger-tint px-4 py-3 text-body text-danger-ink">
          {problem}
        </p>
      )}

      {sum.students === 0 ? (
        <p className={`${cardClass} mt-6 text-body`}>
          No students yet. Add them on the{" "}
          <Link href="/students" className="font-bold underline underline-offset-4">
            Students
          </Link>{" "}
          page first.
        </p>
      ) : (
        <>
          <dl className={`${cardClass} mt-6 grid grid-cols-3 gap-3 text-center`}>
            <div>
              <dt className="text-caption text-ink-muted">Have a card</dt>
              <dd className="text-title font-bold">{sum.with_card}</dd>
            </div>
            <div>
              <dt className="text-caption text-ink-muted">No card yet</dt>
              <dd className="text-title font-bold">{sum.without_card}</dd>
            </div>
            <div>
              <dt className="text-caption text-ink-muted">Not printed</dt>
              <dd className="text-title font-bold">{sum.not_printed}</dd>
            </div>
          </dl>

          {sum.without_card > 0 && (
            <section className={`${cardClass} mt-6`}>
              <h2 className="text-heading font-bold">1. Make the cards</h2>
              <p className="mt-1 text-body text-ink-muted">
                {plural(sum.without_card, "student at school has", "students at school have")} no card yet.
              </p>
              <div className="mt-3">
                <ActionButton
                  action={issueMissingCards}
                  label={`Make cards for ${plural(sum.without_card, "student", "students")}`}
                  pendingLabel="Making cards…"
                  className={`${primaryButtonClass} sm:w-auto`}
                />
              </div>
            </section>
          )}

          {sum.with_card > 0 && (
            <form action="/cards/print" method="get" className={`${cardClass} mt-6 space-y-5`}>
              <h2 className="text-heading font-bold">{sum.without_card > 0 ? "2. Print the cards" : "Print cards"}</h2>
              <fieldset>
                <legend className="text-body font-bold">Which cards?</legend>
                <div className="mt-2 grid gap-2">
                  <Choice name="which" value="unprinted" checked={sum.not_printed > 0} disabled={sum.not_printed === 0}>
                    Only cards not printed yet ({sum.not_printed})
                  </Choice>
                  <Choice name="which" value="class" checked={sum.not_printed === 0}>
                    One class
                  </Choice>
                  <Choice name="which" value="all">
                    Every card ({sum.with_card})
                  </Choice>
                </div>
              </fieldset>
              <label className="block text-body font-bold">
                Class <span className="font-normal text-ink-muted">(when printing one class)</span>
                <select name="class" className={inputClass} defaultValue={classes[0]?.id}>
                  {classes.map((c) => (
                    <option key={c.id} value={c.id}>
                      {classLabel(c.level, c.arm)}
                    </option>
                  ))}
                </select>
              </label>
              <fieldset>
                <legend className="text-body font-bold">Printer</legend>
                <div className="mt-2 grid gap-2">
                  <Choice name="format" value="sheet" checked>
                    A4 paper, 10 cards a page, to cut out and laminate
                  </Choice>
                  <Choice name="format" value="single">
                    Plastic card printer, one card per page
                  </Choice>
                </div>
              </fieldset>
              <p className="text-body text-ink-muted">
                Each card has a front and a back. On A4, print both sides, flipping on the long edge.
              </p>
              <button type="submit" className={`${primaryButtonClass} sm:w-auto`}>
                Download the cards (PDF)
              </button>
            </form>
          )}
        </>
      )}
    </SchoolShell>
  );
}

function Choice({
  name,
  value,
  checked,
  disabled,
  children,
}: {
  name: string;
  value: string;
  checked?: boolean;
  disabled?: boolean;
  children: React.ReactNode;
}) {
  return (
    <label
      className={`flex min-h-12 cursor-pointer items-center gap-3 rounded-[6px] border border-line-strong bg-surface px-3 py-2 text-body transition-colors hover:border-ink has-[:checked]:border-ink has-[:checked]:bg-surface-sunk ${disabled ? "cursor-not-allowed opacity-60" : ""}`}
    >
      <input
        type="radio"
        name={name}
        value={value}
        defaultChecked={checked}
        disabled={disabled}
        className="h-5 w-5 shrink-0 accent-[var(--color-ink)]"
      />
      <span>{children}</span>
    </label>
  );
}
