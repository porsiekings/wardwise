import { notFound } from "next/navigation";
import { Suspense } from "react";
import { FormSkeleton, Loading } from "@/components/skeleton";
import { cardClass } from "@/components/ui";
import { getSite } from "@/lib/website";
import { SchoolShell } from "../../../school-shell";
import { requireWebsiteEditor } from "../../editor";
import { PageEditor } from "./page-editor";

export default function EditPage(props: PageProps<"/s/[subdomain]/website/pages/[page]">) {
  return (
    <Suspense
      fallback={
        <Loading label="Loading the editor">
          <div className="app-hero h-48" />
          <div className="mx-auto -mt-16 w-full max-w-3xl px-4 sm:px-6 lg:px-10">
            <FormSkeleton fields={1} />
          </div>
        </Loading>
      }
    >
      <Editor params={props.params} />
    </Suspense>
  );
}

async function Editor({ params }: { params: Promise<{ subdomain: string; page: string }> }) {
  const { subdomain, page } = await params;
  if (page !== "about" && page !== "admissions") notFound();
  const { me, school } = await requireWebsiteEditor(subdomain);
  const site = await getSite(subdomain);
  return (
    <SchoolShell school={school} me={me} current="website" title={`${page === "about" ? "About page" : "Admissions page"}`} back={{ href: "/website", label: "Back to your website" }}>
      <div className={cardClass}>
        <PageEditor subdomain={subdomain} page={page} initial={site!.pages[page]} />
      </div>
    </SchoolShell>
  );
}
