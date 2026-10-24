import type { Metadata } from "next";
import Link from "next/link";
import { RichText } from "@/lib/rich-text";
import { getSite } from "@/lib/website";
import { InnerPage } from "../site/inner-page";
import { PageHead } from "../site/site-shell";

export async function generateMetadata(props: PageProps<"/s/[subdomain]/about">): Promise<Metadata> {
  const site = await getSite((await props.params).subdomain);
  return { title: site ? `About ${site.school.name}` : "School not found" };
}

export default function AboutPage(props: PageProps<"/s/[subdomain]/about">) {
  return (
    <InnerPage
      params={props.params}
      section="about"
      render={(site) => (
        <>
          <PageHead title={`About ${site.school.short_name}`} intro={site.settings.motto ?? undefined} />
          <div className="wrap">
            {site.pages.about ? (
              <RichText text={site.pages.about} className="prose" />
            ) : (
              <p className="empty">
                {site.school.name}&apos;s story is coming soon. In the meantime,{" "}
                <Link href="/contact" className="font-bold underline underline-offset-4">
                  get in touch
                </Link>{" "}
                or come and visit.
              </p>
            )}
          </div>
        </>
      )}
    />
  );
}
