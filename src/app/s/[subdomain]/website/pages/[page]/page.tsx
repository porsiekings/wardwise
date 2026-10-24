import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { FormSkeleton, Loading } from "@/components/skeleton";
import { textButtonClass } from "@/components/ui";
import { getSite } from "@/lib/website";
import { SchoolShell } from "../../../school-shell";
import { requireWebsiteEditor } from "../../editor";
import { PageEditor } from "./page-editor";

export default function EditPage(props: PageProps<"/s/[subdomain]/website/pages/[page]">) {
  return (
    <Suspense
      fallback={
        <Loading label="Loading the editor">
          <div className="h-28 bg-line motion-safe:animate-pulse" />
          <div className="mx-auto mt-10 w-full max-w-2xl px-4 sm:px-6">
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
    <SchoolShell school={school} me={me} current="website">
      <Link href="/website" className={`${textButtonClass} -ml-2 self-start font-normal`}>
        Back to your website
      </Link>
      <h1 className="text-title font-bold">{page === "about" ? "About page" : "Admissions page"}</h1>
      <PageEditor subdomain={subdomain} page={page} initial={site!.pages[page]} />
    </SchoolShell>
  );
}
