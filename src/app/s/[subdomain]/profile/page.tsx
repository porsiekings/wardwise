import { redirect } from "next/navigation";
import { Suspense } from "react";
import { EmptyState, IconTile, Pill, Row, RowList, SectionTitle } from "@/components/app";
import { CameraIcon, ClassesIcon } from "@/components/icons";
import { Bone, Loading } from "@/components/skeleton";
import { cardClass } from "@/components/ui";
import { isFamilyRole, roleLabel } from "@/lib/roles";
import { classLabel, type Level } from "@/lib/students";
import { signStaffPhotos } from "@/lib/supabase/admin";
import { groupTeaching, type TeachingRow } from "@/lib/teaching";
import { initials } from "@/lib/students";
import { requireMember, schoolOrNotFound } from "../member";
import { SchoolShell } from "../school-shell";

// My profile (step 6): a staff member's own photo, the classes they look after and what they
// teach. Certificates are not shown here: only the proprietor and admins see those.
export default function ProfilePage(props: PageProps<"/s/[subdomain]/profile">) {
  return (
    <Suspense
      fallback={
        <Loading label="Loading your profile">
          <div className="app-hero h-48" />
          <div className="mx-auto -mt-16 w-full max-w-3xl px-4 sm:px-6 lg:px-10">
            <Bone className="h-56 w-full rounded-[28px]" />
          </div>
        </Loading>
      }
    >
      <Profile params={props.params} />
    </Suspense>
  );
}

async function Profile({ params }: { params: Promise<{ subdomain: string }> }) {
  const { subdomain } = await params;
  const school = await schoolOrNotFound(subdomain);
  const { supabase, me } = await requireMember(subdomain);
  if (isFamilyRole(me.role)) redirect("/home");

  const { data: year } = await supabase.from("academic_year").select("id").eq("is_current", true).maybeSingle();
  const [{ data: classRows }, { data: subjectRows }, { data: teachingRows }] = await Promise.all([
    year
      ? supabase.from("class").select("id, level, arm, class_teacher_id").eq("academic_year_id", year.id).order("level").order("arm")
      : Promise.resolve({ data: [] }),
    supabase.from("subject").select("id, name"),
    supabase.from("teaching").select("subject_id, class_id").eq("teacher_id", me.user_id),
  ]);
  const classes = (classRows as { id: string; level: Level; arm: string; class_teacher_id: string | null }[] | null) ?? [];
  const byClass = new Map(classes.map((c) => [c.id, c]));
  const byName = new Map(((subjectRows as { id: string; name: string }[] | null) ?? []).map((s) => [s.id, s.name]));
  const rows: TeachingRow[] = ((teachingRows as { subject_id: string; class_id: string }[] | null) ?? [])
    .filter((t) => byClass.has(t.class_id) && byName.has(t.subject_id))
    .map((t) => {
      const c = byClass.get(t.class_id)!;
      return { subject_id: t.subject_id, subject: byName.get(t.subject_id)!, class_id: t.class_id, level: c.level, arm: c.arm };
    });
  const teaching = groupTeaching(rows);
  const leads = classes.filter((c) => c.class_teacher_id === me.user_id).map((c) => classLabel(c.level, c.arm));
  const photo = me.photo_path ? (await signStaffPhotos([me.photo_path]))[me.photo_path] : null;

  return (
    <SchoolShell school={school} me={me} current="profile" title="My profile" subtitle={`${me.full_name}, ${roleLabel[me.role]}`}>
      <section className={`${cardClass} flex items-center gap-4`}>
        {photo ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={photo} alt="Your photo" width={80} height={80} className="h-20 w-20 shrink-0 rounded-full object-cover" />
        ) : (
          <span aria-hidden className="grid h-20 w-20 shrink-0 place-items-center rounded-full bg-brand-tint font-display text-[26px] font-extrabold text-brand">
            {initials(me.full_name)}
          </span>
        )}
        <div className="min-w-0">
          <p className="font-display text-[22px] font-extrabold leading-tight [overflow-wrap:anywhere]">{me.full_name}</p>
          <p className="mt-1 text-body text-ink-muted">
            {roleLabel[me.role]} at {school.name}
          </p>
        </div>
      </section>
      <RowList className="mt-3">
        <Row href="/your-photo" lead={<IconTile tone="brand"><CameraIcon /></IconTile>} title={photo ? "Change your photo" : "Add your photo"} detail="So everyone at school knows who you are" />
      </RowList>

      {leads.length > 0 && (
        <>
          <SectionTitle>Class teacher of</SectionTitle>
          <div className={`${cardClass} flex flex-wrap gap-2`}>
            {leads.map((c) => (
              <Pill key={c} tone="brand">
                {c}
              </Pill>
            ))}
          </div>
        </>
      )}

      <SectionTitle>You teach</SectionTitle>
      {teaching.length === 0 ? (
        <div className={cardClass}>
          <EmptyState title="No subjects yet" icon={<ClassesIcon />}>
            The proprietor or a school admin gives you your subjects and classes.
          </EmptyState>
        </div>
      ) : (
        <RowList>
          {teaching.map((t) => (
            <Row key={t.subjectId} lead={<IconTile tone="gold"><ClassesIcon /></IconTile>} title={t.subject} detail={t.classes.join(", ")} />
          ))}
        </RowList>
      )}
    </SchoolShell>
  );
}
