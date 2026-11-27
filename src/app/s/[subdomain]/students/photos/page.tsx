import { Suspense } from "react";
import { ActionButton } from "@/components/action-button";
import { EmptyState } from "@/components/app";
import { Sheet, Toast } from "@/components/app-client";
import { CameraIcon } from "@/components/icons";
import { Bone, Loading } from "@/components/skeleton";
import { cardClass, primaryButtonClass, secondaryButtonClass } from "@/components/ui";
import { initials } from "@/lib/students";
import { signStudentPhotos } from "@/lib/supabase/admin";
import { decidePhoto } from "../../my-profile/actions";
import { SchoolShell } from "../../school-shell";
import { requireRecordsManager } from "../records";
import { RejectForm } from "./reject-form";

// Photos to approve (step 9): children's photos their parents sent. Approving makes it the child's
// photo everywhere, ID cards included; "Not suitable" sends the parent a short reason.
export default function PhotosPage(props: PageProps<"/s/[subdomain]/students/photos">) {
  return (
    <Suspense
      fallback={
        <Loading label="Loading photos">
          <div className="app-hero h-48" />
          <div className="mx-auto -mt-16 w-full max-w-6xl px-4 sm:px-6 lg:px-10">
            <Bone className="h-80 w-full rounded-[28px]" />
          </div>
        </Loading>
      }
    >
      <Photos params={props.params} searchParams={props.searchParams} />
    </Suspense>
  );
}

type Waiting = { id: string; student_id: string; student_name: string; class_label: string | null; path: string; current_path: string | null; parent_name: string; created_at: string };

async function Photos({
  params,
  searchParams,
}: {
  params: Promise<{ subdomain: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [{ subdomain }, query] = await Promise.all([params, searchParams]);
  const { supabase, me, school } = await requireRecordsManager(subdomain);
  const { data } = await supabase.rpc("photo_requests_waiting");
  const waiting = (data as Waiting[] | null) ?? [];
  const links = await signStudentPhotos(waiting.flatMap((w) => [w.path, w.current_path]).filter(Boolean) as string[]);
  const saved = query.saved === "approved" ? "Approved. It's the child's photo now, and new ID cards will use it." : query.saved === "rejected" ? "Sent. The parent sees why and can send another." : undefined;

  const picture = (url: string | undefined, name: string, label: string) => (
    <figure className="m-0 grid justify-items-center gap-1.5">
      {url ? (
        // A short-lived private link, never cached by the optimiser.
        // eslint-disable-next-line @next/next/no-img-element
        <img src={url} alt={`${label}: ${name}`} width={128} height={160} className="h-40 w-32 rounded-[16px] object-cover shadow-panel" />
      ) : (
        <span aria-hidden className="grid h-40 w-32 place-items-center rounded-[16px] bg-brand-tint font-display text-[32px] font-extrabold text-brand">
          {initials(name)}
        </span>
      )}
      <figcaption className="text-caption font-bold text-ink-muted">{label}</figcaption>
    </figure>
  );

  return (
    <SchoolShell
      school={school}
      me={me}
      current="students"
      title="Photos to approve"
      subtitle="Children's photos sent by their parents. They show only after you approve them."
      back={{ href: "/students", label: "Back to students" }}
      wide
    >
      {saved && <Toast message={saved} />}
      {waiting.length === 0 ? (
        <div className={cardClass}>
          <EmptyState title="No photos waiting" icon={<CameraIcon />}>
            When a parent sends their child&apos;s photo, it shows here for you to check.
          </EmptyState>
        </div>
      ) : (
        <ul className="grid gap-4 lg:grid-cols-2">
          {waiting.map((w) => (
            <li key={w.id} className={cardClass}>
              <h2 className="text-heading font-bold [overflow-wrap:anywhere]">{w.student_name}</h2>
              <p className="text-caption text-ink-muted">
                {w.class_label ?? "No class"} · sent by {w.parent_name}
              </p>
              <div className="mt-4 flex flex-wrap justify-center gap-6">
                {picture(w.current_path ? links[w.current_path] : undefined, w.student_name, w.current_path ? "Photo now" : "No photo yet")}
                {picture(links[w.path], w.student_name, "New photo")}
              </div>
              <p className="mt-3 text-caption text-ink-muted">Check it&apos;s a clear photo of {w.student_name.split(" ")[0]}&apos;s face, on a plain background.</p>
              <div className="mt-4 flex flex-col gap-2 sm:flex-row">
                <ActionButton action={decidePhoto.bind(null, w.id, true, undefined)} label="Approve" pendingLabel="Approving…" className={`${primaryButtonClass} sm:w-auto`} />
                <Sheet label="Not suitable" title={`${w.student_name}'s photo`} triggerClass={`${secondaryButtonClass} sm:w-auto`}>
                  <RejectForm requestId={w.id} />
                </Sheet>
              </div>
            </li>
          ))}
        </ul>
      )}
    </SchoolShell>
  );
}
