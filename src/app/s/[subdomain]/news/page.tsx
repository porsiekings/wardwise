import type { Metadata } from "next";
import { getNews, getSite } from "@/lib/website";
import { InnerPage } from "../site/inner-page";
import { NewsNote } from "../site/news-note";
import { PageHead } from "../site/site-shell";

export async function generateMetadata(props: PageProps<"/s/[subdomain]/news">): Promise<Metadata> {
  const site = await getSite((await props.params).subdomain);
  return { title: site ? `News and events, ${site.school.name}` : "School not found" };
}

export default function NewsPage(props: PageProps<"/s/[subdomain]/news">) {
  return (
    <InnerPage
      params={props.params}
      section="news"
      render={async (site, subdomain) => {
        const posts = await getNews(subdomain, site.school.id);
        return (
          <>
            <PageHead title="News and events" intro={`What's been happening at ${site.school.short_name}, newest first.`} />
            <div className="wrap">
              {posts.length === 0 ? (
                <p className="empty">No news yet. Check back soon.</p>
              ) : (
                <ul className="news-list">
                  {posts.map((p) => (
                    <li key={p.id}>
                      <NewsNote post={p} />
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </>
        );
      }}
    />
  );
}
