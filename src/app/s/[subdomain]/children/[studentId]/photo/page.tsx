import { redirect } from "next/navigation";
import { Suspense } from "react";
import { Bone, Loading } from "@/components/skeleton";
import { cardClass } from "@/components/ui";
import { signStudentPhotos } from "@/lib/supabase/admin";
import { requireMember, schoolOrNotFound } from "../../../member";
import { SchoolShell } from "../../../school-shell";
import { ChildPhotoForm } from "./child-photo-form";

// A parent sends their child's photo (step 9). It shows once the school has approved it.
export default function ChildPhotoPage(props: PageProps<"/s/[subdomain]/children/[studentId]/photo">) {
  return (
    <Suspense
      fallback={
        <Loading label="Loading">
          <div className="app-hero h-48" />
          <div className="mx-auto -mt-16 w-full max-w-3xl px-4 sm:px-6 lg:px-10">
            <Bone className="h-80 w-full rounded-[28px]" />
          </div>
        </Loading>
      }
    >
      <ChildPhoto params={props.params} />
    </Suspense>
  );
}

type Request = { status: "waiting" | "approved" | "rejected"; reason: string | null; path: string; created_at: string };

async function ChildPhoto({ params }: { params: Promise<{ subdomain: string; studentId: string }> }) {
  const { subdomain, studentId } = await params;
  if (!/^[0-9a-f-]{36}$/.test(studentId)) redirect("/home");
  const school = await schoolOrNotFound(subdomain);
  const { supabase, me } = await requireMember(subdomain);
  if (me.role !== "parent") redirect(`/children/${studentId}`);
  // The access rules only find this parent's own children.
  const { data: kid } = await supabase.from("student").select("full_name, photo_path").eq("id", studentId).maybeSingle();
  const child = kid as { full_name: string; photo_path: string | null } | null;
  if (!child) redirect("/home");
  const { data: last } = await supabase
    .from("photo_request")
    .select("status, reason, path, created_at")
    .eq("student_id", studentId)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  const request = last as Request | null;
  const links = await signStudentPhotos([child.photo_path, request?.status === "waiting" ? request.path : null].filter(Boolean) as string[]);
  const first = child.full_name.split(" ")[0];

  return (
    <SchoolShell
      school={school}
      me={me}
      current="home"
      title={child.photo_path ? `Change ${first}'s photo` : `Add ${first}'s photo`}
      subtitle="The school checks it before it shows"
      back={{ href: `/children/${studentId}`, label: `Back to ${first}'s academics` }}
    >
      {request?.status === "waiting" && (
        <section className={`${cardClass} mb-4 flex items-center gap-4 bg-fill-gold`}>
          {links[request.path] && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={links[request.path]} alt={`The photo you sent of ${first}`} width={72} height={72} className="h-18 w-18 shrink-0 rounded-[16px] object-cover" />
          )}
          <p className="text-body font-bold">Waiting for the school to approve the photo you sent. You can send a different one below.</p>
        </section>
      )}
      {request?.status === "rejected" && (
        <section className={`${cardClass} mb-4 bg-danger-tint`}>
          <p className="text-body font-bold text-danger-ink">The school couldn&apos;t use your last photo: {request.reason}</p>
          <p className="mt-1 text-body">Please try another one below.</p>
        </section>
      )}
      <section className={`${cardClass} p-6`}>
        <ChildPhotoForm studentId={studentId} name={child.full_name} currentUrl={child.photo_path ? (links[child.photo_path] ?? null) : null} />
      </section>
    </SchoolShell>
  );
}
