import type { CSSProperties } from "react";
import { Caveat, Unbounded } from "next/font/google";
import Image from "next/image";
import Link from "next/link";
import { formatPhone } from "@/lib/login-id";
import { ACCENTS } from "@/lib/website-sections";
import { photoUrl, type Site } from "@/lib/website";
import "./site.css";

// The public school website's frame (Version 4 design). Fonts are downloaded at build
// time and served from our own site, so nothing loads from Google when people visit.
// One weight only: a single small file instead of the full variable font (about 50 KB).
const unbounded = Unbounded({ subsets: ["latin"], weight: "700", variable: "--font-unbounded", display: "swap" });
// The handwriting font only dresses small notes and captions, so it never delays the first
// screen: no preload, and it is used only if it arrives quickly (the system font stays otherwise).
const caveat = Caveat({ subsets: ["latin"], weight: ["700"], variable: "--font-caveat", display: "optional", preload: false });

export type SiteSection = "home" | "about" | "admissions" | "news" | "gallery" | "contact";

const NAV: { key: SiteSection; href: string; label: string }[] = [
  { key: "home", href: "/#safe", label: "Safety" },
  { key: "about", href: "/about", label: "About" },
  { key: "admissions", href: "/admissions", label: "Admissions" },
  { key: "news", href: "/news", label: "News" },
  { key: "gallery", href: "/gallery", label: "Gallery" },
  { key: "contact", href: "/contact", label: "Contact" },
];

function Links({ current }: { current: SiteSection }) {
  return (
    <ul className="nav-list">
      {NAV.map((n) => (
        <li key={n.href}>
          <Link href={n.href} aria-current={current === n.key && n.key !== "home" ? "page" : undefined}>
            {n.label}
          </Link>
        </li>
      ))}
      <li>
        <Link className="btn btn-brand" href="/sign-in">
          Portal login
        </Link>
      </li>
    </ul>
  );
}

export function SiteShell({ site, current, children }: { site: Site; current: SiteSection; children: React.ReactNode }) {
  const { school, settings } = site;
  const brand = {
    "--color-brand": school.brand_color,
    "--color-brand-tint": school.tint_color,
  } as CSSProperties;

  return (
    <div style={brand} className={`ws ${unbounded.variable} ${caveat.variable} flex flex-1 flex-col`}>
      <a
        href="#content"
        className="sr-only z-50 bg-white font-bold text-ink focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:px-4 focus:py-3"
      >
        Skip to the page content
      </a>
      <header className="site-header">
        <nav className="wrap bar" aria-label="Main">
          <Link className="brand" href="/">
            {school.logo_path ? (
              <span className="logo">
                <Image src={photoUrl(school.logo_path)} alt="" width={38} height={38} className="h-[38px] w-[38px] object-contain" />
              </span>
            ) : (
              <span className="stripes" aria-hidden>
                {ACCENTS.map((a, i) => (
                  <i key={i} style={{ background: a.fill }} />
                ))}
              </span>
            )}
            {school.name}
          </Link>
          <div className="nav-wide">
            <Links current={current} />
          </div>
          <details className="menu">
            <summary className="btn">Menu</summary>
            <div className="menu-panel">
              <Links current={current} />
            </div>
          </details>
        </nav>
      </header>

      <main id="content" className="flex flex-1 flex-col">
        {children}
      </main>

      <footer className="site-footer">
        <div className="wrap">
          <div className="cols">
            <div>
              <p className="font-[family-name:var(--display)] text-heading font-bold">{school.name}</p>
              {settings.motto && <p className="hand mt-1 text-[24px]">{settings.motto}</p>}
              {settings.address && <p className="mt-2 whitespace-pre-line">{settings.address}</p>}
            </div>
            <div>
              <p className="font-bold">Get in touch</p>
              <ul className="mt-1">
                {settings.phone && (
                  <li>
                    <a href={`tel:${settings.phone}`} className="underline underline-offset-4">
                      {formatPhone(settings.phone)}
                    </a>
                  </li>
                )}
                {settings.email && (
                  <li>
                    <a href={`mailto:${settings.email}`} className="underline underline-offset-4 [overflow-wrap:anywhere]">
                      {settings.email}
                    </a>
                  </li>
                )}
                <li>
                  <Link href="/contact" className="underline underline-offset-4">
                    All contact details
                  </Link>
                </li>
              </ul>
            </div>
            <div>
              <p className="font-bold">For staff and parents</p>
              <Link className="btn mt-3" href="/sign-in">
                Portal login
              </Link>
            </div>
          </div>
          <p className="small">
            © {school.name}. Powered by Wardwise.
          </p>
        </div>
      </footer>
    </div>
  );
}

/** Shared header band for the inner pages (About, Admissions, News, Gallery, Contact). */
export function PageHead({ title, intro }: { title: string; intro?: string }) {
  return (
    <div className="page-head">
      <div className="wrap">
        <h1>{title}</h1>
        {intro && <p>{intro}</p>}
      </div>
    </div>
  );
}
