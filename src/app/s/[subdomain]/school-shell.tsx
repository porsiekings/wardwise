import type { CSSProperties } from "react";
import Image from "next/image";
import Link from "next/link";
import { ActionButton } from "@/components/action-button";
import {
  CardIcon,
  ChartIcon,
  EditIcon,
  ChatIcon,
  ChevronIcon,
  ClassesIcon,
  ClockIcon,
  GateIcon,
  HomeIcon,
  LogIcon,
  MoreIcon,
  PeopleIcon,
  PlusIcon,
  SettingsIcon,
  StudentsIcon,
  WebsiteIcon } from "@/components/icons";
import { pressClass } from "@/components/ui";
import { bricolage } from "@/lib/app-fonts";
import { isFamilyRole, isPeopleManager, roleLabel } from "@/lib/roles";
import type { PublicSchool } from "@/lib/schools";
import { initials } from "@/lib/students";
import { photoUrl } from "@/lib/website";
import { signOut } from "./actions";
import { UnreadCount, UnreadDot } from "./chats/unread";
import type { Me } from "./member";

export type ShellPage =
  | "home"
  | "today"
  | "gate"
  | "times"
  | "messages"
  | "reports"
  | "calendar"
  | "settings"
  | "wording"
  | "students"
  | "classes"
  | "cards"
  | "my-class"
  | "people"
  | "website"
  | "audit"
  | "profile"
  | "chats"
  | "scores"
  | "results";

type Place = { key: ShellPage; href: string; label: string; Icon: (p: { className?: string }) => React.ReactNode };

const HOME: Place = { key: "home", href: "/home", label: "Home", Icon: HomeIcon };
const STUDENTS: Place = { key: "students", href: "/students", label: "Students", Icon: StudentsIcon };
const CARDS: Place = { key: "cards", href: "/cards", label: "ID cards", Icon: CardIcon };
const CLASSES: Place = { key: "classes", href: "/classes", label: "Classes", Icon: ClassesIcon };
const PEOPLE: Place = { key: "people", href: "/people", label: "People", Icon: PeopleIcon };
const WEBSITE: Place = { key: "website", href: "/website", label: "Website", Icon: WebsiteIcon };
const AUDIT: Place = { key: "audit", href: "/audit", label: "Audit log", Icon: LogIcon };
const TODAY: Place = { key: "today", href: "/today", label: "Today at the gate", Icon: ClockIcon };
const GATE: Place = { key: "gate", href: "/gate", label: "Gate screen", Icon: GateIcon };
const MESSAGES: Place = { key: "messages", href: "/messages", label: "Messages", Icon: ChatIcon };
const REPORTS: Place = { key: "reports", href: "/reports", label: "Reports", Icon: ChartIcon };
const SETTINGS: Place = { key: "settings", href: "/settings", label: "Settings", Icon: SettingsIcon };
const MY_CLASS: Place = { key: "my-class", href: "/my-class", label: "My class", Icon: ClassesIcon };
const PROFILE: Place = { key: "profile", href: "/profile", label: "My profile", Icon: PeopleIcon };
const CHATS: Place = { key: "chats", href: "/chats", label: "Chats", Icon: ChatIcon };
const SCORES: Place = { key: "scores", href: "/scores", label: "Scores", Icon: EditIcon };
const RESULTS: Place = { key: "results", href: "/results", label: "Results", Icon: ChartIcon };

/** Where each role can go. The database checks every page again; this only shapes the menus. */
function placesFor(me: Me) {
  if (isPeopleManager(me.role)) {
    return {
      // The laptop menu fits on one screen: the gate screen opens from Today and Home, and every
      // school setting (times, calendar, message wording) from Settings.
      all: [HOME, CHATS, RESULTS, TODAY, REPORTS, MESSAGES, STUDENTS, CARDS, CLASSES, PEOPLE, WEBSITE, AUDIT, SETTINGS, PROFILE],
      bar: [HOME, STUDENTS],
      barEnd: [CARDS],
      more: [CHATS, RESULTS, TODAY, GATE, REPORTS, MESSAGES, CLASSES, PEOPLE, WEBSITE, AUDIT, SETTINGS, PROFILE],
    };
  }
  // Teachers (step 8): Scores in the bar; attendance reports, class results and their profile under More.
  if (me.role === "teacher")
    return { all: [HOME, CHATS, SCORES, MY_CLASS, RESULTS, REPORTS, PROFILE], bar: [HOME, CHATS, SCORES, MY_CLASS], barEnd: [], more: [RESULTS, REPORTS, PROFILE] };
  // Parents (step 7): Home and Chats, with a bottom bar on phones.
  if (me.role === "parent") {
    // Step 9: their own photo and banner.
    const mine: Place = { key: "profile", href: "/my-profile", label: "My profile", Icon: PeopleIcon };
    return { all: [HOME, CHATS, mine], bar: [HOME, CHATS, mine], barEnd: [], more: [] };
  }
  return { all: [HOME], bar: [], barEnd: [], more: [] };
}

/** The school's mark: its logo, or four house-colour squares until a logo is added. */
export function SchoolMark({ school }: { school: PublicSchool }) {
  return (
    <span className="grid h-10 w-10 shrink-0 grid-cols-2 overflow-hidden rounded-[12px] bg-white shadow-[0_0_0_2px_white,0_4px_10px_-2px_rgb(0_0_0/0.25)]">
      {school.logo_path ? (
        <Image src={photoUrl(school.logo_path)} alt="" width={40} height={40} className="col-span-2 h-full w-full object-contain" />
      ) : (
        <>
          <i className="bg-brand" />
          <i className="bg-gold" />
          <i className="bg-house-blue" />
          <i className="bg-house-red" />
        </>
      )}
    </span>
  );
}

// Solid white, so header buttons stay readable over the gold circle (look D).
export const heroButtonClass = `inline-flex min-h-12 items-center justify-center gap-2 rounded-[16px] bg-white px-3.5 font-bold text-ink shadow-[0_8px_18px_-10px_rgb(0_0_0/0.5)] hover:bg-[#eef1f4] ${pressClass}`;

/** The signed-in person in the side menu: a link to their photo for staff, plain for families. */
function Who({ href, children }: { href?: string; children: React.ReactNode }) {
  const className = "flex min-h-12 min-w-0 flex-1 items-center gap-3 rounded-[14px]";
  return href ? (
    <Link href={href} className={`${className} hover:bg-surface-sunk ${pressClass}`}>
      <span className="sr-only">Your photo: </span>
      {children}
    </Link>
  ) : (
    <span className={className}>{children}</span>
  );
}

/**
 * The signed-in app's frame (Option E, 28 October 2026):
 * - a coloured header in the school's colour, with the page title, that the page's first panel sits on;
 * - laptops: a white side menu;
 * - phones and tablets: a floating bottom bar, with a "+" to add a student for the office.
 * Signed-out pages (sign-in, forgotten password) get the header only.
 */
export function SchoolShell({
  school,
  me,
  current: currentPage,
  wide = false,
  title,
  subtitle,
  back,
  actions,
  hero,
  banner,
  lead,
  children,
}: {
  school: PublicSchool;
  me?: Me;
  current?: ShellPage;
  /** Dashboards and lists use the full width on laptops; forms stay narrow and easy to read. */
  wide?: boolean;
  title: string;
  subtitle?: React.ReactNode;
  /** A back button in place of the school's mark (phones) and above the title (laptops). */
  back?: { href: string; label: string };
  /** Buttons on the right of the header (use heroButtonClass). */
  actions?: React.ReactNode;
  /** Extra things under the title, such as a search box. */
  hero?: React.ReactNode;
  /** A parent's own banner picture behind the header (step 9), darkened so the white words stay readable. */
  banner?: string | null;
  /** Something beside the title, such as the parent's photo (step 9). */
  lead?: React.ReactNode;
  children: React.ReactNode;
}) {
  // The school times, calendar and message wording pages live under Settings in the menu.
  const current: ShellPage | undefined =
    currentPage === "times" || currentPage === "calendar" || currentPage === "wording" ? "settings" : currentPage;
  const brand = { "--color-brand": school.brand_color, "--color-brand-tint": school.tint_color } as CSSProperties;
  // Before the two-step code (Stage 10) no page of the school opens, so no menu is shown.
  const beforeCode = me?.two_step === "setup" || me?.two_step === "verify";
  const places = me && !beforeCode ? placesFor(me) : { all: [], bar: [], barEnd: [], more: [] };
  const hasBar = places.bar.length > 1;
  const manager = !!me && isPeopleManager(me.role) && !beforeCode;
  const inMore = places.more.some((p) => p.key === current);
  const width = wide ? "max-w-6xl" : "max-w-3xl";

  const tab = (p: Place) => (
    <li key={p.key} className="flex-1">
      <Link
        href={p.href}
        aria-current={current === p.key ? "page" : undefined}
        className={`grid min-h-14 place-items-center content-center gap-0.5 rounded-[20px] text-[12px] font-bold ${pressClass} ${
          current === p.key ? "text-brand" : "text-ink-muted hover:text-ink"
        }`}
      >
        <span className="relative">
          <p.Icon className={`h-6 w-6 ${current === p.key ? "[stroke-width:2.6]" : ""}`} />
          {p.key === "chats" && <UnreadDot />}
        </span>
        {p.label}
      </Link>
    </li>
  );

  return (
    <div style={brand} className={`app-shell ${bricolage.variable} flex flex-1 flex-col`}>
      <a
        href="#content"
        className="sr-only z-[70] bg-white font-bold text-ink focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:px-4 focus:py-3"
      >
        Skip to the page content
      </a>
      <div className={me ? "flex flex-1 flex-col lg:grid lg:grid-cols-[264px_minmax(0,1fr)]" : "flex flex-1 flex-col"}>
        {/* Laptops: the side menu. */}
        {me && (
          <aside className="hidden lg:block">
            <div className="sticky top-0 flex h-dvh flex-col gap-1 overflow-y-auto px-3.5 py-5">
              <div className="flex items-center gap-3 px-2 pb-5">
                <SchoolMark school={school} />
                <p className="font-bold leading-tight">{school.name}</p>
              </div>
              <nav aria-label="Main">
                <ul className="space-y-0.5">
                  {places.all.map(({ key, href, label, Icon }) => (
                    <li key={key}>
                      <Link
                        href={href}
                        aria-current={current === key ? "page" : undefined}
                        className={`flex min-h-12 items-center gap-3.5 rounded-[14px] px-3.5 font-bold ${pressClass} ${
                          current === key
                            ? "bg-brand text-on-brand shadow-[0_8px_20px_-10px_color-mix(in_srgb,var(--color-brand)_90%,transparent)]"
                            : "text-ink-muted hover:bg-white hover:text-ink"
                        }`}
                      >
                        <Icon />
                        {label}
                        {key === "chats" && <UnreadCount />}
                      </Link>
                    </li>
                  ))}
                </ul>
              </nav>
              <div className="mt-auto flex items-center gap-3 border-t border-line/70 px-2 pt-4">
                <Who href={isFamilyRole(me.role) || beforeCode ? undefined : "/your-photo"}>
                  {me.photo_path ? (
                    // The person's own private photo, fetched after the page (see your-photo/image).
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={`/your-photo/image?v=${encodeURIComponent(me.photo_path.slice(-12))}`}
                      alt=""
                      width={40}
                      height={40}
                      className="h-10 w-10 shrink-0 rounded-[14px] object-cover"
                    />
                  ) : (
                    <span className="grid h-10 w-10 shrink-0 place-items-center rounded-[14px] bg-brand-tint font-display text-[14px] text-brand">
                      {initials(me.full_name)}
                    </span>
                  )}
                  <span className="min-w-0 flex-1 leading-tight">
                    <b className="block truncate">{me.full_name}</b>
                    <span className="text-caption text-ink-muted">{roleLabel[me.role]}</span>
                  </span>
                </Who>
                <ActionButton
                  action={signOut}
                  label="Sign out"
                  pendingLabel="Signing out…"
                  className={`flex min-h-12 shrink-0 items-center rounded-[14px] px-3 font-bold text-ink-muted hover:bg-surface-sunk hover:text-ink ${pressClass}`}
                />
              </div>
            </div>
          </aside>
        )}

        <div className="flex min-w-0 flex-1 flex-col">
          {/* The coloured header with the page title. */}
          <header className={`app-hero app-hero-d on-brand relative overflow-hidden px-4 pb-24 pt-[calc(16px+env(safe-area-inset-top))] text-on-brand sm:px-6 lg:px-10 lg:pt-7 ${banner ? "before:hidden after:hidden" : ""}`}>
            {banner && (
              <>
                {/* A short-lived private link to the parent's own picture. */}
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={banner} alt="" className="absolute inset-0 h-full w-full object-cover" />
                <span aria-hidden className="absolute inset-0 bg-[linear-gradient(180deg,rgb(0_0_0/0.66),rgb(0_0_0/0.6)_60%,rgb(0_0_0/0.68))]" />
              </>
            )}
            <div className={`relative z-10 mx-auto w-full ${width}`}>
              {/* Wraps on narrow phones, so header buttons never cover the school's name. */}
              <div className="flex min-h-12 flex-wrap items-center gap-3">
                {back ? (
                  <Link href={back.href} aria-label={back.label} className={`${heroButtonClass} w-12 px-0 lg:hidden`}>
                    <ChevronIcon className="h-6 w-6 rotate-180" />
                  </Link>
                ) : (
                  <span className={me ? "lg:hidden" : ""}>
                    <SchoolMark school={school} />
                  </span>
                )}
                <p className={`min-w-0 max-w-[65%] flex-1 basis-32 font-bold leading-tight ${me ? "lg:hidden" : ""}`}>{school.name}</p>
                {back && (
                  <Link href={back.href} className={`${heroButtonClass} max-lg:hidden`}>
                    <ChevronIcon className="h-5 w-5 rotate-180" />
                    {back.label}
                  </Link>
                )}
                <span className="hidden flex-1 lg:block" />
                {actions}
                {me && !manager && (
                  <ActionButton action={signOut} label="Sign out" pendingLabel="Signing out…" className={`${heroButtonClass} lg:hidden`} />
                )}
              </div>
              <div className={lead ? "mt-5 flex items-center gap-4" : "mt-5"}>
                {lead}
                <div className="min-w-0 flex-1">
                  <h1 className="font-display text-[32px] font-extrabold leading-[1.05] tracking-[-0.02em] [overflow-wrap:anywhere] [text-wrap:balance] sm:text-[40px] lg:text-[46px]">{title}</h1>
                  {subtitle && <div className="mt-2 text-body font-bold text-white/90">{subtitle}</div>}
                </div>
              </div>
              {hero && <div className="mt-4">{hero}</div>}
            </div>
          </header>

          <main
            id="content"
            className={`relative mx-auto -mt-16 flex w-full ${width} flex-1 flex-col px-4 [&>*:first-child]:mt-0 [&>[role=status]:first-child+*]:mt-0 motion-safe:animate-slide-in sm:px-6 lg:px-10 ${
              hasBar ? "pb-32 lg:pb-12" : "pb-12"
            }`}
          >
            {children}
          </main>
        </div>
      </div>

      {/* Phones and tablets: the floating bottom bar. */}
      {hasBar && (
        <nav
          aria-label="Main"
          data-app-bar
          className="fixed inset-x-3 bottom-[calc(12px+env(safe-area-inset-bottom))] z-40 mx-auto max-w-[520px] rounded-[26px] bg-white/90 p-1.5 shadow-[0_12px_40px_-12px_rgb(16_24_40/0.35),0_0_0_1px_rgb(16_24_40/0.06)] backdrop-blur-xl lg:hidden"
        >
          <ul className="flex items-center">
            {places.bar.map(tab)}
            {manager && (
              <li className="flex-1">
                <Link
                  href="/students/new"
                  aria-label="Add a student"
                  className={`mx-auto -mt-5 grid h-14 w-14 place-items-center rounded-full bg-cta text-ink shadow-[0_10px_20px_-8px_rgb(245_183_0/0.9)] ${pressClass}`}
                >
                  <PlusIcon className="h-7 w-7" />
                </Link>
              </li>
            )}
            {places.barEnd.map(tab)}
            {places.more.length > 0 && (
              <li className="relative flex-1">
                <details className="group">
                  <summary
                    className={`grid min-h-14 cursor-pointer list-none place-items-center content-center gap-0.5 rounded-[20px] text-[12px] font-bold [&::-webkit-details-marker]:hidden ${pressClass} ${
                      inMore ? "text-brand" : "text-ink-muted hover:text-ink"
                    }`}
                  >
                    <MoreIcon className="h-6 w-6" />
                    More
                  </summary>
                  <ul className="absolute bottom-full right-0 mb-4 w-60 rounded-[22px] bg-surface p-2 shadow-lift">
                    {places.more.map(({ key, href, label, Icon }) => (
                      <li key={key}>
                        <Link
                          href={href}
                          aria-current={current === key ? "page" : undefined}
                          className={`flex min-h-12 items-center gap-3 rounded-[14px] px-3 font-bold ${
                            current === key ? "bg-brand-tint text-brand" : "hover:bg-surface-sunk"
                          }`}
                        >
                          <Icon />
                          {label}
                          {key === "chats" && <UnreadCount />}
                        </Link>
                      </li>
                    ))}
                    <li className="mt-1 border-t border-line pt-1">
                      <ActionButton
                        action={signOut}
                        label="Sign out"
                        pendingLabel="Signing out…"
                        className="flex min-h-12 w-full items-center rounded-[14px] px-3 font-bold text-ink-muted hover:bg-surface-sunk"
                      />
                    </li>
                  </ul>
                </details>
              </li>
            )}
          </ul>
        </nav>
      )}
    </div>
  );
}
