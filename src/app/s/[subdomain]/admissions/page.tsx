import type { Metadata } from "next";
import Link from "next/link";
import { RichText } from "@/lib/rich-text";
import { getSite } from "@/lib/website";
import { InnerPage } from "../site/inner-page";
import { PageHead } from "../site/site-shell";

export async function generateMetadata(props: PageProps<"/s/[subdomain]/admissions">): Promise<Metadata> {
  const site = await getSite((await props.params).subdomain);
  return { title: site ? `Admissions at ${site.school.name}` : "School not found" };
}

// Information only. Online applications come later (PRD Phase 5; owner's decision, 24 October 2026).
export default function AdmissionsPage(props: PageProps<"/s/[subdomain]/admissions">) {
  return (
    <InnerPage
      params={props.params}
      section="admissions"
      render={(site) => (
        <>
          <PageHead
            title={`Joining ${site.school.short_name}`}
            intro="How to apply, what to bring, and who to talk to."
          />
          <div className="wrap">
            {site.pages.admissions ? (
              <RichText text={site.pages.admissions} className="prose" />
            ) : (
              <p className="empty">Admissions information is coming soon. Please contact the school office.</p>
            )}
            <div className="joining-card on-brand" style={{ marginBottom: 80 }}>
              <div>
                <h2>Questions about a place?</h2>
                <p>Call, WhatsApp or visit the school office. Online applications are coming soon.</p>
              </div>
              <div className="actions">
                <Link className="btn" href="/contact">
                  Contact the school
                </Link>
              </div>
            </div>
          </div>
        </>
      )}
    />
  );
}
