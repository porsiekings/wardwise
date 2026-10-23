import type { CSSProperties } from "react";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import { Bone, Loading } from "@/components/skeleton";
import { fadeInClass } from "@/components/ui";
import { getPublicSchool } from "@/lib/schools";

const shellClass = "mx-auto w-full max-w-5xl px-4 sm:px-8";

// Placeholder school page: the school's colour is the hero.
// The full public website arrives in Stage 3.
export default function SchoolPage(props: PageProps<"/s/[subdomain]">) {
  return (
    <Suspense fallback={<SchoolSkeleton />}>
      <SchoolHome params={props.params} />
    </Suspense>
  );
}

async function SchoolHome({ params }: { params: Promise<{ subdomain: string }> }) {
  const { subdomain } = await params;
  const school = await getPublicSchool(subdomain);
  if (!school) notFound();

  // Components use the brand tokens; each school fills them with its own colours.
  const brand = {
    "--color-brand": school.brand_color,
    "--color-brand-tint": school.tint_color,
  } as CSSProperties;

  return (
    <div style={brand} className="on-brand flex flex-1 flex-col bg-brand text-on-brand">
      <header className="border-b border-white/25 bg-brand">
        <div className={`${shellClass} py-4`}>
          <p className="text-title font-bold">{school.name}</p>
        </div>
      </header>
      <main className={`${shellClass} ${fadeInClass} flex flex-1 flex-col justify-center py-12 sm:py-20`}>
        <h1 className="max-w-3xl text-display font-bold sm:text-display-lg">Welcome to {school.short_name}</h1>
        <p className="mt-4 max-w-xl text-heading">Portal login is coming soon.</p>
      </main>
      <footer className="border-t border-white/25">
        <p className={`${shellClass} py-4 text-caption`}>Powered by Wardwise</p>
      </footer>
    </div>
  );
}

// Neutral while loading: the school's colour isn't known yet.
function SchoolSkeleton() {
  return (
    <Loading label="Loading the school's page">
      <div className="flex min-h-dvh flex-col bg-surface-sunk">
        <div className="border-b border-line">
          <div className={`${shellClass} py-4`}>
            <Bone className="h-7 w-48" />
          </div>
        </div>
        <div className={`${shellClass} flex flex-1 flex-col justify-center py-12 sm:py-20`}>
          <Bone className="h-10 w-72 max-w-full sm:h-14 sm:w-[28rem]" />
          <Bone className="mt-4 h-6 w-64 max-w-full" />
        </div>
      </div>
    </Loading>
  );
}
