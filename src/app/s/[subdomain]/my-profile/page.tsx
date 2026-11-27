import { redirect } from "next/navigation";
import { Suspense } from "react";
import { SectionTitle } from "@/components/app";
import { Toast } from "@/components/app-client";
import { Bone, Loading } from "@/components/skeleton";
import { cardClass } from "@/components/ui";
import { signStaffPhotos } from "@/lib/supabase/admin";
import { requireMember, schoolOrNotFound } from "../member";
import { SchoolShell } from "../school-shell";
import { setMyPhoto } from "../your-photo/actions";
import { PhotoPicker } from "../your-photo/photo-picker";
import { removeMyBanner, removeParentPhoto, setMyBanner } from "./actions";
import { BannerPicker } from "./banner-picker";

// A parent's own profile (step 9): their photo, which the school's staff see in chats and on
// their record, and a banner picture behind their greeting, which only they see.
export default function MyProfilePage(props: PageProps<"/s/[subdomain]/my-profile">) {
  return (
    <Suspense
      fallback={
        <Loading label="Loading your profile">
          <div className="app-hero h-48" />
          <div className="mx-auto -mt-16 w-full max-w-3xl px-4 sm:px-6 lg:px-10">
            <Bone className="h-80 w-full rounded-[28px]" />
          </div>
        </Loading>
      }
    >
      <MyProfile params={props.params} searchParams={props.searchParams} />
    </Suspense>
  );
}

const SAVED: Record<string, string> = {
  photo: "Your photo is saved.",
  photo_removed: "Your photo is removed.",
  banner_removed: "Your banner is removed.",
};

async function MyProfile({
  params,
  searchParams,
}: {
  params: Promise<{ subdomain: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [{ subdomain }, query] = await Promise.all([params, searchParams]);
  const school = await schoolOrNotFound(subdomain);
  const { supabase, me } = await requireMember(subdomain);
  if (me.role !== "parent") redirect(me.role === "student" ? "/home" : "/profile");
  const { data: row } = await supabase.from("school_member").select("banner_path").eq("user_id", me.user_id).maybeSingle();
  const bannerPath = (row as { banner_path: string | null } | null)?.banner_path ?? null;
  const links = await signStaffPhotos([me.photo_path, bannerPath].filter(Boolean) as string[]);
  const saved = typeof query.saved === "string" ? SAVED[query.saved] : undefined;

  return (
    <SchoolShell school={school} me={me} current="profile" title="My profile" subtitle={me.full_name}>
      {saved && <Toast message={saved} />}
      <section aria-labelledby="photo-title" className={`${cardClass} p-6`}>
        <h2 id="photo-title" className="mb-4 text-heading font-bold">
          Your photo
        </h2>
        <PhotoPicker
          name={me.full_name}
          currentUrl={me.photo_path ? (links[me.photo_path] ?? null) : null}
          save={setMyPhoto.bind(null, "/my-profile?saved=photo")}
          remove={removeParentPhoto}
        />
        <p className="mt-4 text-center text-caption text-ink-muted">The school&apos;s staff see it in chats, so they know who they&apos;re talking to.</p>
      </section>

      <SectionTitle>Your banner</SectionTitle>
      <section aria-label="Your banner" className={cardClass}>
        <BannerPicker currentUrl={bannerPath ? (links[bannerPath] ?? null) : null} save={setMyBanner} remove={removeMyBanner} />
      </section>
    </SchoolShell>
  );
}
