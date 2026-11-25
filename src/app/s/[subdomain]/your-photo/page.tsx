import { redirect } from "next/navigation";
import { Suspense } from "react";
import { Toast } from "@/components/app-client";
import { Loading } from "@/components/skeleton";
import { cardClass, textButtonClass } from "@/components/ui";
import { isFamilyRole } from "@/lib/roles";
import { signStaffPhotos } from "@/lib/supabase/admin";
import { requireMember, schoolOrNotFound } from "../member";
import { SchoolShell } from "../school-shell";
import { removeMyPhoto, setMyPhoto } from "./actions";
import { PhotoPicker } from "./photo-picker";

// "Your photo" (Stage 10c-3): staff add their photo right after choosing their first password
// (?first=1), or any time from the reminder on their home page or their name in the menu.
export default function YourPhotoPage(props: PageProps<"/s/[subdomain]/your-photo">) {
  return (
    <Suspense
      fallback={
        <Loading label="Loading">
          <div className="app-hero h-48" />
          <div className="mx-auto -mt-16 w-full max-w-md px-4">
            <div className="h-96 rounded-[24px] bg-surface motion-safe:animate-pulse" />
          </div>
        </Loading>
      }
    >
      <YourPhoto params={props.params} searchParams={props.searchParams} />
    </Suspense>
  );
}

const SAVED: Record<string, string> = { removed: "Your photo was removed." };

async function YourPhoto({
  params,
  searchParams,
}: {
  params: Promise<{ subdomain: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [{ subdomain }, query] = await Promise.all([params, searchParams]);
  const school = await schoolOrNotFound(subdomain);
  const { me } = await requireMember(subdomain);
  // Parents and students are not asked for a photo.
  if (isFamilyRole(me.role)) redirect("/home");

  const first = query.first === "1";
  const links = me.photo_path ? await signStaffPhotos([me.photo_path]) : {};
  const currentUrl = me.photo_path ? (links[me.photo_path] ?? null) : null;
  const saved = typeof query.saved === "string" ? SAVED[query.saved] : undefined;
  const next = first ? "/home?photo=added" : "/home?photo=saved";

  return (
    <SchoolShell
      school={school}
      me={me}
      title={currentUrl ? "Your photo" : "Add your photo"}
      subtitle={first ? "One last step, so everyone at school knows who you are." : undefined}
      back={first ? undefined : { href: "/home", label: "Home" }}
    >
      {saved && <Toast message={saved} />}
      <section className={`${cardClass} mx-auto w-full max-w-md p-6`}>
        <PhotoPicker name={me.full_name} currentUrl={currentUrl} save={setMyPhoto.bind(null, next)} remove={removeMyPhoto} />
        <p className="mt-6 border-t border-line pt-4 text-center text-caption text-ink-muted">
          A clear photo of your face. Only the proprietor and admins at {school.short_name} can see it.
        </p>
      </section>
      <p className="mt-4 text-center">
        {/* A full page load: it works even if tapped while the page is still arriving. */}
        <a href="/home" className={textButtonClass}>
          {first ? "Skip for now" : "Back to home"}
        </a>
      </p>
    </SchoolShell>
  );
}
