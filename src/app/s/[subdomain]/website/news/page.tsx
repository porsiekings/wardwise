import Link from "next/link";
import { Suspense } from "react";
import { CardListSkeleton, Loading } from "@/components/skeleton";
import { cardLinkClass, primaryButtonClass, textButtonClass } from "@/components/ui";
import { shortDate } from "@/lib/website";
import { SchoolShell } from "../../school-shell";
import { requireWebsiteEditor } from "../editor";

type Row = { id: string; title: string; status: "draft" | "published"; published_at: string | null; updated_at: string };

export default function NewsEditorList(props: PageProps<"/s/[subdomain]/website/news">) {
  return (
    <Suspense
      fallback={
        <Loading label="Loading news">
          <div className="h-28 bg-line motion-safe:animate-pulse" />
          <div className="mx-auto mt-10 w-full max-w-2xl px-4 sm:px-6">
            <CardListSkeleton count={4} cardHeight="h-[76px]" />
          </div>
        </Loading>
      }
    >
      <List params={props.params} searchParams={props.searchParams} />
    </Suspense>
  );
}

async function List({
  params,
  searchParams,
}: {
  params: Promise<{ subdomain: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [{ subdomain }, query] = await Promise.all([params, searchParams]);
  const { supabase, me, school, schoolId } = await requireWebsiteEditor(subdomain);
  // The school's own posts, drafts included (the access rules only allow its admins this).
  const { data, error } = await supabase
    .from("news_post")
    .select("id, title, status, published_at, updated_at")
    .eq("school_id", schoolId)
    .order("updated_at", { ascending: false });
  const posts = (data as Row[] | null) ?? [];
  return (
    <SchoolShell school={school} me={me} current="website">
      <Link href="/website" className={`${textButtonClass} -ml-2 self-start font-normal`}>
        Back to your website
      </Link>
      <h1 className="text-title font-bold">News and events</h1>
      {query.saved === "deleted" && (
        <p role="status" className="mt-4 rounded-[6px] bg-success-tint px-4 py-3 text-body text-success-ink">
          The post is deleted.
        </p>
      )}
      <Link href="/website/news/new" className={`${primaryButtonClass} mt-4 sm:w-auto`}>
        Write a new post
      </Link>
      {error ? (
        <p role="alert" className="mt-6 rounded-[6px] bg-danger-tint px-4 py-3 text-body text-danger-ink">
          News could not be loaded. Refresh the page to try again.
        </p>
      ) : posts.length === 0 ? (
        <p className="mt-6 rounded-[12px] bg-surface p-6 text-body">No posts yet. Write your first one.</p>
      ) : (
        <ul className="mt-6 space-y-3">
          {posts.map((p) => (
            <li key={p.id}>
              <Link href={`/website/news/${p.id}`} className={`${cardLinkClass} flex items-center gap-3`}>
                <span className="min-w-0 flex-1">
                  <span className="block text-body font-bold">{p.title}</span>
                  <span className="block text-caption text-ink-muted">
                    {p.status === "published" && p.published_at
                      ? `Published ${shortDate.format(new Date(p.published_at))}`
                      : `Draft, last saved ${shortDate.format(new Date(p.updated_at))}`}
                  </span>
                </span>
                {p.status === "draft" && (
                  <span className="rounded-[6px] bg-warning-tint px-2 text-caption font-bold text-warning-ink">Draft</span>
                )}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </SchoolShell>
  );
}
