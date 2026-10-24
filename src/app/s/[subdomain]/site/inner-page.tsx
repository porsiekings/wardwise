import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Bone, Loading } from "@/components/skeleton";
import { getSite, type Site } from "@/lib/website";
import { SiteShell, type SiteSection } from "./site-shell";

/**
 * Wraps an inner page (About, Admissions, News, Gallery, Contact): loads the school's
 * site, shows a designed loading state, and "School not found" for unknown addresses.
 */
export function InnerPage({
  params,
  section,
  render,
}: {
  params: Promise<{ subdomain: string }>;
  section: SiteSection;
  render: (site: Site, subdomain: string) => Promise<React.ReactNode> | React.ReactNode;
}) {
  return (
    <Suspense fallback={<InnerSkeleton />}>
      <Inner params={params} section={section} render={render} />
    </Suspense>
  );
}

async function Inner({
  params,
  section,
  render,
}: {
  params: Promise<{ subdomain: string }>;
  section: SiteSection;
  render: (site: Site, subdomain: string) => Promise<React.ReactNode> | React.ReactNode;
}) {
  const { subdomain } = await params;
  const site = await getSite(subdomain);
  if (!site) notFound();
  return (
    <SiteShell site={site} current={section}>
      {await render(site, subdomain)}
    </SiteShell>
  );
}

function InnerSkeleton() {
  return (
    <Loading label="Loading the page">
      <div className="flex min-h-dvh flex-col bg-white">
        <div className="h-[75px] border-b-[3px] border-ink" />
        <div className="border-b-[3px] border-ink bg-surface-sunk">
          <div className="mx-auto w-full max-w-[1180px] px-4 py-14">
            <Bone className="h-12 w-72 max-w-full" />
            <Bone className="mt-4 h-6 w-96 max-w-full" />
          </div>
        </div>
        <div className="mx-auto w-full max-w-[1180px] px-4 py-12">
          <Bone className="h-6 w-full max-w-2xl" />
          <Bone className="mt-3 h-6 w-full max-w-xl" />
          <Bone className="mt-3 h-6 w-full max-w-2xl" />
        </div>
      </div>
    </Loading>
  );
}
