import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Bone, Loading } from "@/components/skeleton";
import { formatPhone } from "@/lib/login-id";
import { excerpt } from "@/lib/rich-text";
import { ACCENTS, HOUSE_COLOURS } from "@/lib/website-sections";
import { getGallery, getSite, photoUrl, type Site } from "@/lib/website";
import { DayTabs, HouseBoard, LifeTabs, Mosaic, PrintStack, Quotes, SafeScene } from "./site/interactive";
import { NewsNote } from "./site/news-note";
import { SiteShell } from "./site/site-shell";

export async function generateMetadata(props: PageProps<"/s/[subdomain]">): Promise<Metadata> {
  const { subdomain } = await props.params;
  const site = await getSite(subdomain);
  if (!site) return { title: "School not found" };
  const description = site.settings.welcome ?? site.settings.motto ?? `Welcome to ${site.school.name}.`;
  const firstPrint = site.sections.prints[0];
  return {
    title: site.school.name,
    description,
    openGraph: { title: site.school.name, description, ...(firstPrint ? { images: [photoUrl(firstPrint.path)] } : {}) },
  };
}

// The school's homepage (Version 4 design, chosen by the owner). Each section shows
// only when the school has filled it in, except the safety promise, which every
// Wardwise school makes.
export default function SchoolHomePage(props: PageProps<"/s/[subdomain]">) {
  return (
    <Suspense fallback={<HomeSkeleton />}>
      <SchoolHome params={props.params} />
    </Suspense>
  );
}

async function SchoolHome({ params }: { params: Promise<{ subdomain: string }> }) {
  const { subdomain } = await params;
  const site = await getSite(subdomain);
  if (!site) notFound();
  const gallery = (await getGallery(subdomain, site.school.id)).slice(0, 8);
  const { sections } = site;

  return (
    <SiteShell site={site} current="home">
      <Hero site={site} />
      <SafeArrivals site={site} />
      {sections.day.length >= 2 && (
        <section className="day" id="day">
          <div className="wrap">
            <h2>A day at {site.school.short_name}</h2>
            <p className="intro">Tap a time to walk through a school day, from the moment students arrive to the moment they head home.</p>
            <DayTabs
              shortName={site.school.short_name}
              items={sections.day.map((d) => ({ ...d, url: d.path ? photoUrl(d.path) : null }))}
            />
          </div>
        </section>
      )}
      {sections.houses.length > 0 && (
        <section className="wrap houses" id="houses">
          <h2>Our houses</h2>
          <p className="intro">Every student belongs to a house. Tap Cheer for yours.</p>
          <HouseBoard
            houses={sections.houses.map((h) => ({
              ...h,
              fill: HOUSE_COLOURS[h.colour].fill,
              text: HOUSE_COLOURS[h.colour].text,
            }))}
          />
        </section>
      )}
      {sections.life.length > 0 && (
        <section className="life" id="life">
          <div className="wrap">
            <h2>Life at {site.school.short_name}</h2>
            <LifeTabs
              items={sections.life.map((l, i) => ({
                ...l,
                url: l.path ? photoUrl(l.path) : null,
                fill: ACCENTS[i % 4].fill,
                ink: ACCENTS[i % 4].text,
              }))}
            />
          </div>
        </section>
      )}
      {gallery.length >= 3 && (
        <section className="wrap gallery" id="gallery">
          <div className="news-head">
            <div>
              <h2>Snapshots</h2>
              <p className="intro">Tap any photo to see it larger.</p>
            </div>
            <Link className="btn" href="/gallery">
              The whole gallery
            </Link>
          </div>
          <Mosaic photos={gallery.map((g) => ({ url: photoUrl(g.image_path), caption: g.caption }))} />
        </section>
      )}
      {site.latestNews.length > 0 && <LatestNews site={site} />}
      {sections.quotes.length > 0 && (
        <section className="wrap voices" aria-labelledby="voicesTitle">
          <h2 id="voicesTitle">In parents&apos; words</h2>
          <Quotes quotes={sections.quotes} />
        </section>
      )}
      <Joining site={site} />
      <Visit site={site} />
    </SiteShell>
  );
}

function Hero({ site }: { site: Site }) {
  const { school, settings, sections } = site;
  return (
    <section className="wrap hero">
      <div>
        <h1>{settings.motto ?? `Welcome to ${school.name}`}</h1>
        {settings.welcome && <p className="lead">{settings.welcome}</p>}
        <div className="actions" style={settings.welcome ? undefined : { marginTop: 28 }}>
          <Link className="btn btn-brand" href="/admissions">
            How to apply
          </Link>
          <Link className="btn" href="/contact">
            Book a visit
          </Link>
        </div>
        <a className="safe-badge" href="#safe">
          <span className="shield" aria-hidden>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
              <path d="M12 2l8 3v6c0 5-3.5 9.5-8 11-4.5-1.5-8-6-8-11V5z" />
              <path d="M8.5 12l2.5 2.5 4.5-5" />
            </svg>
          </span>
          Parents get a message when their child arrives
        </a>
      </div>
      {sections.prints.length > 0 ? (
        <PrintStack
          prints={sections.prints.map((p) => ({ url: photoUrl(p.path), caption: p.caption }))}
          tapes={ACCENTS.map((a) => a.fill)}
        />
      ) : (
        <div className="stack" aria-hidden>
          <div className="crest-card">
            {school.logo_path ? (
              <Image src={photoUrl(school.logo_path)} alt="" width={220} height={220} className="rounded-[24px] bg-white p-4" />
            ) : (
              <span>{school.short_name.charAt(0).toUpperCase()}</span>
            )}
          </div>
        </div>
      )}
    </section>
  );
}

function SafeArrivals({ site }: { site: Site }) {
  return (
    <section className="safe" id="safe" aria-labelledby="safeTitle">
      <div className="wrap">
        <div className="safe-text">
          <h2 id="safeTitle">Know your ward is safe, every school day</h2>
          <p className="lead">
            Every {site.school.short_name} student checks in and out at the gate with their own ID card. The moment they
            do, their parents get a message.
          </p>
          <ul className="promises">
            <li style={{ ["--c" as string]: "var(--color-brand)" }}>
              <div>
                <b>Scanned at the gate</b>
                <span>Each ID card carries a secure code. A scan takes about two seconds.</span>
              </div>
            </li>
            <li style={{ ["--c" as string]: "var(--gold)" }}>
              <div>
                <b>A message right away</b>
                <span>On WhatsApp or by SMS, within a minute of your child arriving.</span>
              </div>
            </li>
            <li style={{ ["--c" as string]: "var(--blue)" }}>
              <div>
                <b>And when they leave</b>
                <span>Another message when they check out at home time.</span>
              </div>
            </li>
            <li style={{ ["--c" as string]: "var(--red)" }}>
              <div>
                <b>Not in by the start of school?</b>
                <span>If your child hasn&apos;t arrived, the school lets you know.</span>
              </div>
            </li>
          </ul>
          <p className="by">Peace of mind, powered by Wardwise</p>
        </div>
        <SafeScene schoolName={site.school.name} shortName={site.school.short_name} />
      </div>
    </section>
  );
}

function LatestNews({ site }: { site: Site }) {
  return (
    <section className="news" id="news">
      <div className="wrap">
        <div className="news-head">
          <h2>What&apos;s been happening</h2>
          <Link className="btn btn-gold-shadow" href="/news">
            All news
          </Link>
        </div>
        <div className="notes">
          {site.latestNews.map((post) => (
            <NewsNote key={post.id} post={post} />
          ))}
        </div>
      </div>
    </section>
  );
}

function Joining({ site }: { site: Site }) {
  return (
    <section className="wrap joining" id="joining">
      <div className="joining-card on-brand">
        <div>
          <h2>Joining {site.school.short_name}</h2>
          <p>
            {site.pages.admissions
              ? excerpt(site.pages.admissions, 220)
              : "Find out how to apply, which classes are open, and who to talk to."}
          </p>
        </div>
        <div className="actions">
          <Link className="btn" href="/admissions">
            How to apply
          </Link>
        </div>
      </div>
    </section>
  );
}

function Visit({ site }: { site: Site }) {
  const { settings } = site;
  return (
    <section className="wrap visit" id="visit">
      <div>
        <h2>Come and see us</h2>
        <p className="intro">
          {settings.office_hours ? `${settings.office_hours}. ` : ""}Call or WhatsApp to book a visit.
        </p>
      </div>
      <ul>
        {settings.address && (
          <li>
            <span>
              Visit <small>{settings.address}</small>
            </span>
          </li>
        )}
        {settings.phone && (
          <li>
            <a href={`tel:${settings.phone}`}>
              Call <small>{formatPhone(settings.phone)}</small>
            </a>
          </li>
        )}
        {settings.whatsapp && (
          <li>
            <a href={`https://wa.me/${settings.whatsapp.replace(/^\+/, "")}`}>
              WhatsApp <small>{formatPhone(settings.whatsapp)}</small>
            </a>
          </li>
        )}
        {settings.email && (
          <li>
            <a href={`mailto:${settings.email}`}>
              Email <small>{settings.email}</small>
            </a>
          </li>
        )}
        {!settings.address && !settings.phone && !settings.whatsapp && !settings.email && (
          <li>
            <a href="/contact">
              Contact details <small>See how to reach us</small>
            </a>
          </li>
        )}
      </ul>
    </section>
  );
}

// Neutral while loading: the school's colour isn't known yet.
function HomeSkeleton() {
  return (
    <Loading label="Loading the school's website">
      <div className="flex min-h-dvh flex-col bg-white">
        <div className="h-[75px] border-b-[3px] border-ink" />
        <div className="mx-auto grid w-full max-w-[1180px] gap-10 px-4 py-14 md:grid-cols-2">
          <div>
            <Bone className="h-12 w-full max-w-lg sm:h-16" />
            <Bone className="mt-4 h-12 w-3/4 sm:h-16" />
            <Bone className="mt-6 h-6 w-full max-w-md" />
            <div className="mt-8 flex gap-3">
              <Bone className="h-[52px] w-36" />
              <Bone className="h-[52px] w-36" />
            </div>
          </div>
          <Bone className="h-[400px] w-full rounded-[4px]" />
        </div>
      </div>
    </Loading>
  );
}
