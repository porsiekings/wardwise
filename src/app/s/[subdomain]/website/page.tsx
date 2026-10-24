import Link from "next/link";
import { Suspense } from "react";
import { Bone, Loading } from "@/components/skeleton";
import { cardLinkClass, primaryButtonClass } from "@/components/ui";
import { SchoolShell } from "../school-shell";
import { requireWebsiteEditor } from "./editor";

const PARTS = [
  { href: "/website/details", title: "School details and logo", text: "Motto, welcome, address, phone, WhatsApp, email and logo." },
  { href: "/website/section/prints", title: "Photo prints", text: "The photos you can flick through at the top of the homepage." },
  { href: "/website/section/day", title: "A day at your school", text: "The times of the school day, with a photo and a few words each." },
  { href: "/website/section/houses", title: "Houses", text: "Your houses, their colours and points." },
  { href: "/website/section/life", title: "Life at your school", text: "Tabs such as Academics, Sports and Clubs." },
  { href: "/website/section/quotes", title: "Parents' words", text: "Short quotes from parents, with their permission." },
  { href: "/website/pages/about", title: "About page", text: "Your school's story and values." },
  { href: "/website/pages/admissions", title: "Admissions page", text: "How to apply and what to bring." },
  { href: "/website/news", title: "News and events", text: "Write posts, save drafts, publish when ready." },
  { href: "/website/gallery", title: "Gallery", text: "Add, order and remove photos." },
];

export default function WebsiteEditorHome(props: PageProps<"/s/[subdomain]/website">) {
  return (
    <Suspense
      fallback={
        <Loading label="Loading the website editor">
          <div className="h-28 bg-line motion-safe:animate-pulse" />
          <div className="mx-auto mt-10 grid w-full max-w-2xl gap-3 px-4 sm:grid-cols-2 sm:px-6">
            {Array.from({ length: 6 }, (_, i) => (
              <Bone key={i} className="h-28 rounded-[12px]" />
            ))}
          </div>
        </Loading>
      }
    >
      <Hub params={props.params} />
    </Suspense>
  );
}

async function Hub({ params }: { params: Promise<{ subdomain: string }> }) {
  const { subdomain } = await params;
  const { me, school } = await requireWebsiteEditor(subdomain);
  return (
    <SchoolShell school={school} me={me} current="website">
      <h1 className="text-title font-bold">Your website</h1>
      <p className="mt-2 text-body text-ink-muted">
        Change what visitors see on {school.short_name}&apos;s website. Every change shows straight away and is
        recorded in the audit log.
      </p>
      <a href="/" target="_blank" className={`${primaryButtonClass} mt-4 sm:w-auto`}>
        View my website
      </a>
      <ul className="mt-6 grid gap-3 sm:grid-cols-2">
        {PARTS.map((p) => (
          <li key={p.href}>
            <Link href={p.href} className={`${cardLinkClass} block h-full p-5`}>
              <span className="block text-heading font-bold">{p.title}</span>
              <span className="mt-1 block text-body text-ink-muted">{p.text}</span>
            </Link>
          </li>
        ))}
      </ul>
      <p className="mt-6 text-body text-ink-muted">
        The safety section (“Know your ward is safe”) is on every Wardwise school&apos;s website and needs no editing.
      </p>
    </SchoolShell>
  );
}
