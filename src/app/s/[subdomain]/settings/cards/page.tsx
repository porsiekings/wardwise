import Link from "next/link";
import { Suspense } from "react";
import { Toast } from "@/components/app-client";
import { Bone, Loading } from "@/components/skeleton";
import { DESIGN_IDS, DESIGNS, isDesignId } from "@/lib/card-designs";
import { classLabel, type Level } from "@/lib/students";
import { signStudentPhotos } from "@/lib/supabase/admin";
import { cardLook } from "../../cards/card-assets";
import { CardPreview } from "../../cards/card-preview";
import { SchoolShell } from "../../school-shell";
import { requireRecordsManager } from "../../students/records";
import { DesignForm } from "./design-form";

// Settings → ID card design (step 10): four designs in the school's colours, shown with one of
// the school's own students. The choice is used for every card and day pass printed from now on.
export default function CardDesignPage(props: PageProps<"/s/[subdomain]/settings/cards">) {
  return (
    <Suspense
      fallback={
        <Loading label="Loading the card designs">
          <div className="app-hero h-48" />
          <div className="mx-auto -mt-16 grid w-full max-w-5xl gap-4 px-4 sm:px-6 md:grid-cols-2 lg:px-10">
            <Bone className="h-96 w-full rounded-[28px]" />
            <Bone className="h-96 w-full rounded-[28px]" />
          </div>
        </Loading>
      }
    >
      <CardDesign params={props.params} searchParams={props.searchParams} />
    </Suspense>
  );
}

type Sample = { full_name: string; admission_no: string; photo_path: string | null; class: { level: Level; arm: string } | null };

async function CardDesign({
  params,
  searchParams,
}: {
  params: Promise<{ subdomain: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [{ subdomain }, query] = await Promise.all([params, searchParams]);
  const { supabase, me, school } = await requireRecordsManager(subdomain);
  // One of the school's own students, someone with a photo if possible, so the designs look like
  // the real thing. Two quick lookups rather than sorting every student.
  const columns = "full_name, admission_no, photo_path, class:class!student_school_id_class_id_fkey(level, arm)";
  const [look, { data: withPhoto }] = await Promise.all([
    cardLook(supabase, school),
    supabase.from("student").select(columns).eq("status", "active").not("photo_path", "is", null).limit(1),
  ]);
  let sample = (withPhoto as Sample[] | null)?.[0];
  if (!sample) {
    const { data } = await supabase.from("student").select(columns).eq("status", "active").limit(1);
    sample = (data as Sample[] | null)?.[0];
  }
  const photos = sample?.photo_path ? await signStudentPhotos([sample.photo_path]) : {};
  const student = sample
    ? { name: sample.full_name, admissionNo: sample.admission_no, classLabel: sample.class ? classLabel(sample.class.level, sample.class.arm) : null }
    : undefined;
  const saved = isDesignId(query.saved) ? DESIGNS[query.saved].name : null;

  return (
    <SchoolShell
      school={school}
      me={me}
      current="settings"
      title="ID card design"
      subtitle="How your students' ID cards and day passes look when printed. Every design keeps the same QR size, so the gate reads them all."
      back={{ href: "/settings", label: "Back to settings" }}
      wide
    >
      {saved && <Toast message={`${saved} saved. Cards and day passes print in this design from now on.`} />}
      <DesignForm
        current={look.design}
        choices={DESIGN_IDS.map((id) => ({
          id,
          name: DESIGNS[id].name,
          about: DESIGNS[id].about,
          picture: <CardPreview design={id} school={look.preview} student={student} photoUrl={sample?.photo_path ? photos[sample.photo_path] : null} caption={null} tilt={false} />,
        }))}
      />
      <p className="mt-4 px-1 text-caption text-ink-muted">
        Cards already printed keep working whichever design you choose. To print new ones, go to{" "}
        <Link href="/cards" className="font-bold text-ink underline underline-offset-4">
          ID cards
        </Link>
        .
      </p>
    </SchoolShell>
  );
}
