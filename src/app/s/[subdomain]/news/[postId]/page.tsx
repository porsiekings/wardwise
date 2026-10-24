import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { RichText } from "@/lib/rich-text";
import { getNews, getSite, longDate, photoUrl } from "@/lib/website";
import { InnerPage } from "../../site/inner-page";

async function findPost(subdomain: string, postId: string) {
  const site = await getSite(subdomain);
  if (!site) return null;
  // Only published posts are ever returned to visitors, so drafts can't be found here.
  return (await getNews(subdomain, site.school.id)).find((p) => p.id === postId) ?? null;
}

export async function generateMetadata(props: PageProps<"/s/[subdomain]/news/[postId]">): Promise<Metadata> {
  const { subdomain, postId } = await props.params;
  const post = await findPost(subdomain, postId);
  return post ? { title: post.title } : { title: "News not found" };
}

export default function NewsPostPage(props: PageProps<"/s/[subdomain]/news/[postId]">) {
  return (
    <InnerPage
      params={props.params}
      section="news"
      render={async (_site, subdomain) => {
        const { postId } = await props.params;
        const post = await findPost(subdomain, postId);
        if (!post) notFound();
        return (
          <article className="wrap article">
            <Link className="btn" href="/news">
              ‹ All news
            </Link>
            <p className="hand mt-8 text-[26px]">
              {post.event_date ? `Event: ${longDate.format(new Date(post.event_date))}` : longDate.format(new Date(post.published_at))}
            </p>
            <h1 className="mb-6 max-w-[22ch] text-[clamp(30px,4.6vw,52px)]">{post.title}</h1>
            {post.image_path && (
              <div className="lead-photo">
                <Image src={photoUrl(post.image_path)} alt={post.image_alt ?? ""} fill priority sizes="(min-width: 960px) 900px, 100vw" className="object-cover" />
              </div>
            )}
            {post.body && <RichText text={post.body} className="max-w-[70ch] text-[18px]" />}
          </article>
        );
      }}
    />
  );
}
