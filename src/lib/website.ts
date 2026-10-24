import { cacheLife, cacheTag } from "next/cache";
import { getPublicSchool, schoolTag, type PublicSchool } from "@/lib/schools";
import { createPublicClient } from "@/lib/supabase/server";
import { readSections, type Sections } from "@/lib/website-sections";

// A school's public website content, kept ready so pages open fast on slow data.
// The editor refreshes it the moment an admin saves (see website/actions.ts).
// Visitors' access rules only ever return published content of active schools.

export const websiteTag = (subdomain: string) => `website:${subdomain}`;

export type WebsiteSettings = {
  motto: string | null;
  welcome: string | null;
  address: string | null;
  phone: string | null;
  whatsapp: string | null;
  email: string | null;
  office_hours: string | null;
  facebook_url: string | null;
  instagram_url: string | null;
};

export type NewsPost = {
  id: string;
  title: string;
  body: string;
  event_date: string | null;
  image_path: string | null;
  image_alt: string | null;
  published_at: string;
};

export type GalleryPhoto = { id: string; image_path: string; caption: string };

export type Site = {
  school: PublicSchool;
  settings: WebsiteSettings;
  sections: Sections;
  pages: { about: string; admissions: string };
  latestNews: NewsPost[];
};

const EMPTY_SETTINGS: WebsiteSettings = {
  motto: null,
  welcome: null,
  address: null,
  phone: null,
  whatsapp: null,
  email: null,
  office_hours: null,
  facebook_url: null,
  instagram_url: null,
};

const NEWS_COLUMNS = "id, title, body, event_date, image_path, image_alt, published_at";

/** Public address of a photo in the school's website storage. */
export function photoUrl(path: string): string {
  return `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/school-website/${path}`;
}

export async function getSite(subdomain: string): Promise<Site | null> {
  "use cache";
  cacheTag(websiteTag(subdomain), schoolTag(subdomain));
  cacheLife("minutes");
  const school = await getPublicSchool(subdomain);
  if (!school) return null;

  const db = createPublicClient();
  const [settings, pages, news] = await Promise.all([
    db.from("website_settings").select("*").eq("school_id", school.id).maybeSingle(),
    db.from("website_page").select("page, body").eq("school_id", school.id),
    db
      .from("news_post")
      .select(NEWS_COLUMNS)
      .eq("school_id", school.id)
      .order("published_at", { ascending: false })
      .limit(3),
  ]);
  if (settings.error || pages.error || news.error) throw new Error("Website content could not be loaded.");

  const pageText = (page: string) =>
    (pages.data as { page: string; body: string }[]).find((p) => p.page === page)?.body ?? "";
  return {
    school,
    settings: { ...EMPTY_SETTINGS, ...(settings.data as Partial<WebsiteSettings> | null) },
    sections: readSections(settings.data),
    pages: { about: pageText("about"), admissions: pageText("admissions") },
    latestNews: (news.data as NewsPost[]) ?? [],
  };
}

export async function getNews(subdomain: string, schoolId: string): Promise<NewsPost[]> {
  "use cache";
  cacheTag(websiteTag(subdomain));
  cacheLife("minutes");
  const { data, error } = await createPublicClient()
    .from("news_post")
    .select(NEWS_COLUMNS)
    .eq("school_id", schoolId)
    .order("published_at", { ascending: false })
    .limit(100);
  if (error) throw new Error("News could not be loaded.");
  return data as NewsPost[];
}

export async function getGallery(subdomain: string, schoolId: string): Promise<GalleryPhoto[]> {
  "use cache";
  cacheTag(websiteTag(subdomain));
  cacheLife("minutes");
  const { data, error } = await createPublicClient()
    .from("gallery_photo")
    .select("id, image_path, caption")
    .eq("school_id", schoolId)
    .order("sort_order")
    .order("created_at");
  if (error) throw new Error("The gallery could not be loaded.");
  return data as GalleryPhoto[];
}

/** "Saturday 15 November 2026" */
export const longDate = new Intl.DateTimeFormat("en-NG", {
  timeZone: "Africa/Lagos",
  weekday: "long",
  day: "numeric",
  month: "long",
  year: "numeric",
});

/** "15 Nov 2026" */
export const shortDate = new Intl.DateTimeFormat("en-NG", {
  timeZone: "Africa/Lagos",
  day: "numeric",
  month: "short",
  year: "numeric",
});
