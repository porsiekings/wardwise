import Link from "next/link";
import { ChevronIcon } from "@/components/icons";
import { cardClass, pressClass } from "@/components/ui";

// Building blocks of the signed-in app (Option E, 28 October 2026).

export type Tone = "brand" | "gold" | "blue" | "red" | "purple" | "grey";

const TONE: Record<Tone, string> = {
  brand: "bg-brand-tint text-brand",
  gold: "bg-gold-tint text-gold-ink",
  blue: "bg-blue-tint text-blue-ink",
  red: "bg-red-tint text-red-ink",
  purple: "bg-purple-tint text-purple-ink",
  grey: "bg-surface-sunk text-ink",
};
export const toneClass = (t: Tone) => TONE[t];

/** Look D: soft colour fills for number tiles (ink text on each is at least 9:1). */
const FILL: Record<Tone, string> = {
  brand: "bg-fill-green",
  gold: "bg-fill-gold",
  blue: "bg-fill-blue",
  red: "bg-fill-red",
  purple: "bg-fill-purple",
  grey: "bg-surface",
};

/** An icon in a soft colour square. */
export function IconTile({ tone, children, size = "md" }: { tone: Tone; children: React.ReactNode; size?: "md" | "lg" }) {
  const box = size === "lg" ? "h-12 w-12 rounded-[16px]" : "h-11 w-11 rounded-[14px]";
  return <span className={`grid shrink-0 place-items-center ${box} ${TONE[tone]}`}>{children}</span>;
}

/**
 * A section heading above a group of panels or rows, with an optional link on the right.
 * A page's first heading sits on the school-colour header, so it turns white by itself (globals.css).
 * `onHero`: force that, for a heading that isn't the first thing on the page.
 */
export function SectionTitle({ children, action, onHero = false }: { children: React.ReactNode; action?: React.ReactNode; onHero?: boolean }) {
  return (
    <div className={`section-title mb-2.5 mt-7 flex min-h-11 items-center justify-between gap-3 px-1 ${onHero ? "on-brand text-on-brand" : ""}`}>
      <h2 className="font-display text-[22px] font-extrabold leading-tight tracking-[-0.01em]">{children}</h2>
      {action}
    </div>
  );
}

/** A group of rows on one white panel. */
export function RowList({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return <ul className={`${cardClass} p-1.5 ${className}`}>{children}</ul>;
}

type RowProps = {
  title: React.ReactNode;
  detail?: React.ReactNode;
  lead?: React.ReactNode;
  trail?: React.ReactNode;
  href?: string;
  /** Rows that open something show a chevron unless given another trail. */
  chevron?: boolean;
};

/** One tappable row: something on the left, a title and a detail line, and a count or chevron on the right. */
export function Row({ title, detail, lead, trail, href, chevron = !!href }: RowProps) {
  const body = (
    <>
      {lead}
      <span className="min-w-0 flex-1">
        <span className="block font-bold leading-snug [overflow-wrap:anywhere]">{title}</span>
        {detail && <span className="mt-0.5 block text-caption text-ink-muted">{detail}</span>}
      </span>
      {trail ?? (chevron && <ChevronIcon className="h-5 w-5 text-[#98a2b3]" />)}
    </>
  );
  const layout = "flex min-h-16 items-center gap-3.5 rounded-[18px] px-3 py-2";
  return (
    <li className="border-t border-line first:border-0 [&:has(+li:hover)]:border-transparent hover:border-transparent">
      {href ? (
        <Link href={href} className={`${layout} ${pressClass} hover:bg-surface-sunk`}>
          {body}
        </Link>
      ) : (
        <div className={layout}>{body}</div>
      )}
    </li>
  );
}

/** A round count badge, for the right side of a row. */
export function Count({ n, tone }: { n: number; tone: Tone }) {
  return (
    <span className={`grid h-8 min-w-8 place-items-center rounded-full px-2.5 text-caption font-bold ${TONE[tone]}`}>{n}</span>
  );
}

/** A small number tile with an icon. */
export function MiniStat({
  value,
  label,
  tone,
  icon,
  href,
}: {
  value: number;
  label: string;
  tone: Tone;
  icon: React.ReactNode;
  href?: string;
}) {
  const body = (
    <>
      <span className="grid h-10 w-10 place-items-center rounded-[13px] bg-white/70 text-ink">{icon}</span>
      <b className="mt-3 block font-display text-[30px] font-extrabold leading-none sm:text-[34px]">{value}</b>
      <span className="mt-1.5 block text-caption font-bold leading-snug text-ink">{label}</span>
    </>
  );
  const box = `block rounded-[24px] p-4 shadow-panel ${FILL[tone]}`;
  return href ? (
    <Link href={href} className={`${box} ${pressClass} hover:shadow-lift`}>
      {body}
    </Link>
  ) : (
    <div className={box}>{body}</div>
  );
}

/** A big number with a ring showing a share of it (for example students with printed cards). */
export function BigStat({
  label,
  value,
  share,
  shareLabel,
  note,
}: {
  label: string;
  value: number;
  share: number;
  shareLabel: string;
  note: React.ReactNode;
}) {
  const pct = Math.max(0, Math.min(100, Math.round(share)));
  return (
    <div className={`${cardClass} grid grid-cols-[1fr_auto] items-center gap-3`}>
      <div className="min-w-0">
        <p className="text-caption font-bold text-ink-muted">{label}</p>
        <p className="mt-1.5 font-display text-[48px] font-extrabold leading-none tracking-[-0.02em] sm:text-[56px]">{value}</p>
        <p className="mt-3 inline-flex rounded-full bg-brand-tint px-3 py-1 text-caption font-bold text-brand">{note}</p>
      </div>
      <div
        role="img"
        aria-label={`${pct}% ${shareLabel}`}
        className="grid h-[92px] w-[92px] place-items-center rounded-full"
        style={{ background: `conic-gradient(var(--color-brand) ${pct}%, var(--color-line) 0)` }}
      >
        <span className="grid h-[70px] w-[70px] place-items-center rounded-full bg-surface text-center leading-none">
          <span>
            <b className="block font-display text-[18px] font-extrabold">{pct}%</b>
            <span className="mt-0.5 block text-[12px] font-bold text-ink-muted">{shareLabel}</span>
          </span>
        </span>
      </div>
    </div>
  );
}

/** A square quick action in a sideways-scrolling row. */
export function QuickAction({ href, label, tone, icon }: { href: string; label: string; tone: Tone; icon: React.ReactNode }) {
  return (
    <Link
      href={href}
      className={`grid w-[108px] shrink-0 snap-start justify-items-center gap-2 rounded-[24px] bg-surface px-2 py-4 text-center text-caption font-bold shadow-panel ${pressClass} hover:shadow-lift`}
    >
      <IconTile tone={tone} size="lg">
        {icon}
      </IconTile>
      {label}
    </Link>
  );
}

export function QuickActions({ children }: { children: React.ReactNode }) {
  return (
    <div className="-mx-1 flex snap-x gap-3 overflow-x-auto px-1 pb-2 pt-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
      {children}
    </div>
  );
}

/** A friendly empty screen with a next step. */
export function EmptyState({
  title,
  children,
  icon,
  action,
}: {
  title: string;
  children?: React.ReactNode;
  icon?: React.ReactNode;
  action?: React.ReactNode;
}) {
  return (
    <div className="grid justify-items-center px-4 py-10 text-center">
      {icon && (
        <IconTile tone="brand" size="lg">
          {icon}
        </IconTile>
      )}
      <p className="mt-3 text-heading font-bold">{title}</p>
      {children && <div className="mt-1.5 max-w-sm text-body text-ink-muted">{children}</div>}
      {action && <div className="mt-5 w-full max-w-xs">{action}</div>}
    </div>
  );
}

/** A status pill. */
export function Pill({ tone, children }: { tone: Tone; children: React.ReactNode }) {
  return (
    <span className={`inline-flex max-w-full items-center gap-1.5 rounded-full px-3 py-1 text-caption [text-wrap:balance] font-bold ${TONE[tone]}`}>
      {children}
    </span>
  );
}

/** Label and value pairs in a two-column grid. */
export function Facts({ items }: { items: [string, React.ReactNode][] }) {
  return (
    <dl className="grid grid-cols-2 gap-x-4">
      {items.map(([k, v]) => (
        <div key={k} className="py-3">
          <dt className="text-caption text-ink-muted">{k}</dt>
          <dd className="mt-0.5 font-bold [overflow-wrap:anywhere]">{v}</dd>
        </div>
      ))}
    </dl>
  );
}

/** "Good morning" in Lagos time. */
export function greeting(firstName: string) {
  const hour = Number(
    new Intl.DateTimeFormat("en-GB", { hour: "numeric", hour12: false, timeZone: "Africa/Lagos" }).format(new Date()),
  );
  const part = hour < 12 ? "morning" : hour < 17 ? "afternoon" : "evening";
  return `Good ${part}, ${firstName}`;
}

/** Today's date as people in Lagos read it: "Wednesday, 28 October". */
export const todayInLagos = () =>
  new Intl.DateTimeFormat("en-NG", { weekday: "long", day: "numeric", month: "long", timeZone: "Africa/Lagos" }).format(new Date());
