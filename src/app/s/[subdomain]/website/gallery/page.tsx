import { Toast } from "@/components/app-client";
import { Suspense } from "react";
import { Bone, Loading } from "@/components/skeleton";
import { cardClass } from "@/components/ui";
import { SchoolShell } from "../../school-shell";
import { photoBase, requireWebsiteEditor } from "../editor";
import { GalleryManager } from "./gallery-manager";

const SAVED: Record<string, string> = {
  added: "Photo added to the gallery.",
  moved: "New order saved.",
  removed: "Photo removed from the gallery.",
};

export default function GalleryEditorPage(props: PageProps<"/s/[subdomain]/website/gallery">) {
  return (
    <Suspense
      fallback={
        <Loading label="Loading the gallery">
          <div className="app-hero h-48" />
          <div className="mx-auto mt-10 grid w-full max-w-2xl grid-cols-2 gap-3 px-4 sm:px-6">
            {Array.from({ length: 4 }, (_, i) => (
              <Bone key={i} className="h-40 rounded-[12px]" />
            ))}
          </div>
        </Loading>
      }
    >
      <Gallery params={props.params} searchParams={props.searchParams} />
    </Suspense>
  );
}

async function Gallery({
  params,
  searchParams,
}: {
  params: Promise<{ subdomain: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [{ subdomain }, query] = await Promise.all([params, searchParams]);
  const { supabase, me, school, schoolId } = await requireWebsiteEditor(subdomain);
  const { data } = await supabase
    .from("gallery_photo")
    .select("id, image_path, caption")
    .eq("school_id", schoolId)
    .order("sort_order")
    .order("created_at");
  const saved = typeof query.saved === "string" ? SAVED[query.saved] : undefined;
  return (
    <SchoolShell school={school} me={me} current="website" title="Gallery" back={{ href: "/website", label: "Back to your website" }} subtitle="The first 8 photos also appear on your homepage.">
      {saved && <Toast message={saved} />}
      <div className={cardClass}>
        <GalleryManager
          key={query.saved as string | undefined}
          subdomain={subdomain}
          photos={(data as { id: string; image_path: string; caption: string }[] | null) ?? []}
          publicBase={photoBase()}
          />
      </div>
    </SchoolShell>
  );
}
