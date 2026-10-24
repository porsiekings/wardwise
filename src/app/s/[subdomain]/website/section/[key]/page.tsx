import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { FormSkeleton, Loading } from "@/components/skeleton";
import { textButtonClass } from "@/components/ui";
import { getSite } from "@/lib/website";
import { LIMITS, type SectionKey } from "@/lib/website-sections";
import { SchoolShell } from "../../../school-shell";
import { photoBase, requireWebsiteEditor } from "../../editor";
import { SectionEditor } from "./section-editor";

const TITLES: Record<SectionKey, (school: string) => { title: string; intro: string }> = {
  prints: () => ({ title: "Photo prints", intro: "Up to 4 photos visitors can flick through at the top of your homepage, each with a short handwritten caption." }),
  day: (s) => ({ title: `A day at ${s}`, intro: "Up to 6 moments of the school day. The first and last also show the message parents get at arrival and home time." }),
  houses: () => ({ title: "Houses", intro: "Up to 4 houses. Points are optional: add them to show the current standings." }),
  life: (s) => ({ title: `Life at ${s}`, intro: "Up to 4 tabs, such as Academics, Sports, Clubs and arts, Care and safety." }),
  quotes: () => ({ title: "Parents' words", intro: "Up to 6 short quotes. Only use quotes that parents have agreed you can publish." }),
};

export default function SectionPage(props: PageProps<"/s/[subdomain]/website/section/[key]">) {
  return (
    <Suspense
      fallback={
        <Loading label="Loading the editor">
          <div className="h-28 bg-line motion-safe:animate-pulse" />
          <div className="mx-auto mt-10 w-full max-w-2xl px-4 sm:px-6">
            <FormSkeleton fields={4} />
          </div>
        </Loading>
      }
    >
      <Editor params={props.params} />
    </Suspense>
  );
}

async function Editor({ params }: { params: Promise<{ subdomain: string; key: string }> }) {
  const { subdomain, key } = await params;
  if (!(key in LIMITS)) notFound();
  const k = key as SectionKey;
  const { me, school } = await requireWebsiteEditor(subdomain);
  const site = await getSite(subdomain);
  const { title, intro } = TITLES[k](school.short_name);
  return (
    <SchoolShell school={school} me={me} current="website">
      <Link href="/website" className={`${textButtonClass} -ml-2 self-start font-normal`}>
        Back to your website
      </Link>
      <h1 className="text-title font-bold">{title}</h1>
      <p className="mt-2 text-body text-ink-muted">{intro}</p>
      <SectionEditor
        subdomain={subdomain}
        sectionKey={k}
        initial={site!.sections[k] as unknown as Record<string, unknown>[]}
        limit={LIMITS[k]}
        publicBase={photoBase()}
      />
    </SchoolShell>
  );
}
