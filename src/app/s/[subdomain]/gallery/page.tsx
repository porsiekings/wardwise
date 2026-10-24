import type { Metadata } from "next";
import { getGallery, getSite, photoUrl } from "@/lib/website";
import { Mosaic } from "../site/interactive";
import { InnerPage } from "../site/inner-page";
import { PageHead } from "../site/site-shell";

export async function generateMetadata(props: PageProps<"/s/[subdomain]/gallery">): Promise<Metadata> {
  const site = await getSite((await props.params).subdomain);
  return { title: site ? `Gallery, ${site.school.name}` : "School not found" };
}

export default function GalleryPage(props: PageProps<"/s/[subdomain]/gallery">) {
  return (
    <InnerPage
      params={props.params}
      section="gallery"
      render={async (site, subdomain) => {
        const photos = await getGallery(subdomain, site.school.id);
        return (
          <>
            <PageHead title="Gallery" intro={`Life at ${site.school.short_name}. Tap any photo to see it larger.`} />
            <div className="wrap" style={{ paddingBottom: 80 }}>
              {photos.length === 0 ? (
                <p className="empty">Photos are coming soon.</p>
              ) : (
                <Mosaic photos={photos.map((p) => ({ url: photoUrl(p.image_path), caption: p.caption }))} />
              )}
            </div>
          </>
        );
      }}
    />
  );
}
