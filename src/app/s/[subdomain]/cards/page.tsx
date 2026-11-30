import Link from "next/link";
import { Suspense } from "react";
import { ActionButton } from "@/components/action-button";
import { EmptyState, IconTile, MiniStat } from "@/components/app";
import { Toast } from "@/components/app-client";
import { CardIcon, PrintIcon, ShieldIcon, StudentsIcon } from "@/components/icons";
import { Bone, Loading } from "@/components/skeleton";
import { cardClass, inputClass, pressClass, primaryButtonClass, secondaryButtonClass } from "@/components/ui";
import { classLabel } from "@/lib/students";
import { SchoolShell } from "../school-shell";
import { issueMissingCards } from "../students/actions";
import { currentClasses, requireRecordsManager } from "../students/records";
import { DESIGNS } from "@/lib/card-designs";
import { cardLook } from "./card-assets";
import { CardPreview } from "./card-preview";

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
          <div className="app-hero h-48" />
          <div className="mx-auto -mt-16 w-full max-w-6xl px-4 sm:px-6 lg:px-10">
            <Bone className="h-36 w-full rounded-[24px]" />
            <Bone className="mt-5 h-80 w-full rounded-[24px]" />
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
  const [{ data }, { classes }, look] = await Promise.all([supabase.rpc("cards_summary"), currentClasses(supabase), cardLook(supabase, school)]);
  const sum = (data as Summary[] | null)?.[0] ?? { students: 0, with_card: 0, without_card: 0, not_printed: 0 };
  const made = typeof query.made === "string" ? Number(query.made) : null;
  const problem = typeof query.print === "string" ? PRINT_PROBLEMS[query.print] : undefined;

  return (
    <SchoolShell
      school={school}
      me={me}
      current="cards"
      wide
      title="ID cards"
      subtitle="Each QR code holds a secret random code, never the student's number."
    >
      {made !== null && <Toast message={made === 0 ? "Every student already has a card." : `${plural(made, "card", "cards")} made. Ready to print.`} />}
      {problem && (
        <p role="alert" className={`${cardClass} mb-5 font-bold text-danger-ink`}>
          {problem}
        </p>
      )}

      {sum.students === 0 ? (
        <div className={cardClass}>
          <EmptyState
            title="No students yet"
            icon={<StudentsIcon />}
            action={
              <Link href="/students" className={primaryButtonClass}>
                Go to students
              </Link>
            }
          >
            Add your students first. Then make and print their cards here.
          </EmptyState>
        </div>
      ) : (
        <div className="grid items-start gap-5 xl:grid-cols-[1fr_380px]">
          <div className="space-y-5">
            <div className="grid grid-cols-3 gap-3">
              <MiniStat value={sum.with_card} label="have a card" tone="brand" icon={<CardIcon />} />
              <MiniStat value={sum.without_card} label="no card yet" tone="red" icon={<ShieldIcon />} />
              <MiniStat value={sum.not_printed} label="not printed" tone="gold" icon={<PrintIcon />} />
            </div>

            {sum.without_card > 0 && (
              <section className={`${cardClass} flex flex-wrap items-center gap-4`}>
                <IconTile tone="red" size="lg">
                  <CardIcon />
                </IconTile>
                <div className="min-w-0 flex-1">
                  <h2 className="text-heading font-bold">Make the missing cards</h2>
                  <p className="text-caption text-ink-muted">
                    {plural(sum.without_card, "student at school has", "students at school have")} no card yet.
                  </p>
                </div>
                <ActionButton
                  action={issueMissingCards}
                  label={`Make cards for ${plural(sum.without_card, "student", "students")}`}
                  pendingLabel="Making cards…"
                  className={`${primaryButtonClass} sm:w-auto`}
                />
              </section>
            )}

            {sum.with_card > 0 && (
              <form action="/cards/print" method="get" className={`${cardClass} space-y-5`}>
                <h2 className="text-heading font-bold">Print cards</h2>
                <fieldset>
                  <legend className="mb-2 font-bold">Which cards?</legend>
                  <div className="grid gap-2.5 sm:grid-cols-3">
                    <Choice name="which" value="unprinted" checked={sum.not_printed > 0} disabled={sum.not_printed === 0} detail={`${sum.not_printed} cards`}>
                      Not printed yet
                    </Choice>
                    <Choice name="which" value="class" checked={sum.not_printed === 0} detail="Choose below">
                      One class
                    </Choice>
                    <Choice name="which" value="all" detail={`${sum.with_card} cards`}>
                      Every card
                    </Choice>
                  </div>
                </fieldset>
                <label className="block font-bold">
                  Class
                  <select name="class" className={inputClass} defaultValue={classes[0]?.id}>
                    {classes.map((c) => (
                      <option key={c.id} value={c.id}>
                        {classLabel(c.level, c.arm)}
                      </option>
                    ))}
                  </select>
                </label>
                <fieldset>
                  <legend className="mb-2 font-bold">Printer</legend>
                  <div className="grid gap-2.5 sm:grid-cols-2">
                    <Choice name="format" value="sheet" checked detail="10 a page, cut out and laminate">
                      A4 paper
                    </Choice>
                    <Choice name="format" value="single" detail="One card per page">
                      Card printer
                    </Choice>
                  </div>
                </fieldset>
                <button type="submit" className={primaryButtonClass}>
                  <PrintIcon className="h-5 w-5" />
                  Download the cards (PDF)
                </button>
                <p className="text-center text-caption text-ink-muted">On A4, print both sides, flipping on the long edge.</p>
              </form>
            )}
          </div>
          <aside className={`${cardClass} xl:sticky xl:top-6`}>
            <h2 className="mb-4 text-heading font-bold">What a card looks like</h2>
            <CardPreview design={look.design} school={look.preview} caption={`${DESIGNS[look.design].name} design. The back says where to return it if found.`} />
            <Link href="/settings/cards" className={`${secondaryButtonClass} mt-4`}>
              Change the design
            </Link>
          </aside>
        </div>
      )}
    </SchoolShell>
  );
}

function Choice({
  name,
  value,
  checked,
  disabled,
  detail,
  children,
}: {
  name: string;
  value: string;
  checked?: boolean;
  disabled?: boolean;
  detail: string;
  children: React.ReactNode;
}) {
  return (
    <label
      className={`flex min-h-16 cursor-pointer items-center gap-3 rounded-[16px] border-2 border-line bg-surface px-4 py-2 transition-colors hover:border-ink-muted has-[:checked]:border-brand has-[:checked]:bg-brand-tint ${pressClass} ${
        disabled ? "cursor-not-allowed opacity-60" : ""
      }`}
    >
      <input
        type="radio"
        name={name}
        value={value}
        defaultChecked={checked}
        disabled={disabled}
        className="h-5 w-5 shrink-0 accent-[var(--color-brand)]"
      />
      <span className="leading-tight">
        <b className="block">{children}</b>
        <span className="text-caption text-ink-muted">{detail}</span>
      </span>
    </label>
  );
}
