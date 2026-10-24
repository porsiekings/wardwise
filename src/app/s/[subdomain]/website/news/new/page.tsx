import Link from "next/link";
import { Suspense } from "react";
import { FormSkeleton, Loading } from "@/components/skeleton";
import { textButtonClass } from "@/components/ui";
import { SchoolShell } from "../../../school-shell";
import { photoBase, requireWebsiteEditor } from "../../editor";
import { NewsForm } from "../news-form";

export default function NewNewsPage(props: PageProps<"/s/[subdomain]/website/news/new">) {
  return (
    <Suspense
      fallback={
        <Loading label="Loading the form">
          <div className="h-28 bg-line motion-safe:animate-pulse" />
          <div className="mx-auto mt-10 w-full max-w-2xl px-4 sm:px-6">
            <FormSkeleton fields={3} />
          </div>
        </Loading>
      }
    >
      <New params={props.params} />
    </Suspense>
  );
}

async function New({ params }: { params: Promise<{ subdomain: string }> }) {
  const { subdomain } = await params;
  const { me, school } = await requireWebsiteEditor(subdomain);
  return (
    <SchoolShell school={school} me={me} current="website">
      <Link href="/website/news" className={`${textButtonClass} -ml-2 self-start font-normal`}>
        Back to news
      </Link>
      <h1 className="text-title font-bold">Write a new post</h1>
      <NewsForm
        subdomain={subdomain}
        postId={null}
        publicBase={photoBase()}
        initial={{ title: "", body: "", event_date: "", image_path: null, image_alt: "", status: "draft" }}
      />
    </SchoolShell>
  );
}
