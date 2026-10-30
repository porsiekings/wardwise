import { Suspense } from "react";
import { FormSkeleton, Loading } from "@/components/skeleton";
import { cardClass } from "@/components/ui";
import { SchoolShell } from "../../../school-shell";
import { photoBase, requireWebsiteEditor } from "../../editor";
import { NewsForm } from "../news-form";

export default function NewNewsPage(props: PageProps<"/s/[subdomain]/website/news/new">) {
  return (
    <Suspense
      fallback={
        <Loading label="Loading the form">
          <div className="app-hero h-48" />
          <div className="mx-auto -mt-16 w-full max-w-3xl px-4 sm:px-6 lg:px-10">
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
    <SchoolShell school={school} me={me} current="website" title="Write a new post" back={{ href: "/website/news", label: "Back to news" }}>
      <div className={cardClass}>
        <NewsForm
          subdomain={subdomain}
          postId={null}
          publicBase={photoBase()}
          initial={{ title: "", body: "", event_date: "", image_path: null, image_alt: "", status: "draft" }}
          />
      </div>
    </SchoolShell>
  );
}
