import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { FormSkeleton, Loading } from "@/components/skeleton";
import { textButtonClass } from "@/components/ui";
import { SchoolShell } from "../../../school-shell";
import { photoBase, requireWebsiteEditor } from "../../editor";
import { NewsForm, type NewsValues } from "../news-form";

const SAVED: Record<string, string> = {
  created: "Saved as a draft. Visitors can't see it until you publish.",
  saved: "Changes saved.",
  published: "Published. Visitors can see it now.",
  unpublished: "Unpublished. Visitors can no longer see it.",
};

export default function EditNewsPage(props: PageProps<"/s/[subdomain]/website/news/[postId]">) {
  return (
    <Suspense
      fallback={
        <Loading label="Loading the post">
          <div className="h-28 bg-line motion-safe:animate-pulse" />
          <div className="mx-auto mt-10 w-full max-w-2xl px-4 sm:px-6">
            <FormSkeleton fields={3} />
          </div>
        </Loading>
      }
    >
      <Edit params={props.params} searchParams={props.searchParams} />
    </Suspense>
  );
}

async function Edit({
  params,
  searchParams,
}: {
  params: Promise<{ subdomain: string; postId: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [{ subdomain, postId }, query] = await Promise.all([params, searchParams]);
  const { supabase, me, school, schoolId } = await requireWebsiteEditor(subdomain);
  const { data } = await supabase
    .from("news_post")
    .select("title, body, event_date, image_path, image_alt, status")
    .eq("id", postId)
    .eq("school_id", schoolId)
    .maybeSingle();
  if (!data) notFound();
  const post = data as NewsValues & { event_date: string | null; image_alt: string | null };
  const saved = typeof query.saved === "string" ? SAVED[query.saved] : undefined;
  return (
    <SchoolShell school={school} me={me} current="website">
      <Link href="/website/news" className={`${textButtonClass} -ml-2 self-start font-normal`}>
        Back to news
      </Link>
      <h1 className="text-title font-bold">{post.status === "published" ? "Edit published post" : "Edit draft"}</h1>
      {saved && (
        <p role="status" className="mt-4 rounded-[6px] bg-success-tint px-4 py-3 text-body text-success-ink">
          {saved}
        </p>
      )}
      <NewsForm
        subdomain={subdomain}
        postId={postId}
        publicBase={photoBase()}
        initial={{ ...post, event_date: post.event_date ?? "", image_alt: post.image_alt ?? "" }}
      />
    </SchoolShell>
  );
}
