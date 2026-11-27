import { IconTile, Pill, Row, RowList, SectionTitle } from "@/components/app";
import { Sheet, Toast } from "@/components/app-client";
import { ActionButton } from "@/components/action-button";
import { ClassesIcon, PlusIcon, ShieldIcon } from "@/components/icons";
import { classLabel, type Level } from "@/lib/students";
import { groupTeaching, type TeachingRow } from "@/lib/teaching";
import { removeTeaching } from "../profile-actions";
import { TeachingForm } from "../profile-forms";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { Bone, FormSkeleton, Loading } from "@/components/skeleton";
import { cardClass, chipButtonClass, dangerButtonClass } from "@/components/ui";
import { formatPhone } from "@/lib/login-id";
import { isFamilyRole, isPeopleManager, manageableRoles, roleLabel, staffRolesFor } from "@/lib/roles";
import { requireMember, schoolOrNotFound } from "../../member";
import { SchoolShell } from "../../school-shell";
import { PERSON_COLUMNS, type Person } from "../people-data";
import { PersonControls } from "./person-controls";
import { signStaffPhotos } from "@/lib/supabase/admin";
import { removePersonPhoto, setPersonPhoto } from "../../your-photo/actions";
import { PhotoPicker } from "../../your-photo/photo-picker";

const savedMessages: Record<string, string> = {
  role: "Their role is changed.",
  disabled: "Their account is switched off. They can no longer sign in or see anything.",
  active: "Their account is switched back on.",
  two_step: "Their two-step sign-in is reset. They'll set it up again next time they sign in.",
  photo: "Their photo is saved.",
  photo_removed: "Their photo is removed.",
  teaching: "Subjects saved.",
  teaching_removed: "That subject is taken away from them.",
};

export default function PersonPage(props: PageProps<"/s/[subdomain]/people/[userId]">) {
  return (
    <Suspense
      fallback={
        <Loading label="Loading their account">
          <div className="app-hero h-48" />
          <div className="mx-auto -mt-16 w-full max-w-3xl px-4 sm:px-6 lg:px-10">
            <Bone className="h-7 w-56" />
            <Bone className="mt-3 h-6 w-72 max-w-full" />
            <FormSkeleton fields={1} />
          </div>
        </Loading>
      }
    >
      <PersonDetails params={props.params} searchParams={props.searchParams} />
    </Suspense>
  );
}

async function PersonDetails({
  params,
  searchParams,
}: {
  params: Promise<{ subdomain: string; userId: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [{ subdomain, userId }, query] = await Promise.all([params, searchParams]);
  const school = await schoolOrNotFound(subdomain);
  const { supabase, me } = await requireMember(subdomain);
  if (!isPeopleManager(me.role)) redirect("/home");

  // The access rules only find people at this person's own school.
  const { data } = await supabase.from("school_member").select(PERSON_COLUMNS).eq("user_id", userId).maybeSingle();
  const person = data as Person | null;
  if (!person) notFound();
  const roles = manageableRoles(me.role);
  const canManage = roles.includes(person.role) && person.user_id !== me.user_id;
  const saved = typeof query.saved === "string" ? savedMessages[query.saved] : undefined;
  // Stage 10: proprietors and school admins sign in in two steps.
  const usesTwoStep = person.role === "proprietor" || person.role === "school_admin";
  const staff = !isFamilyRole(person.role);
  const links = person.photo_path ? await signStaffPhotos([person.photo_path]) : {};
  const photoUrl = person.photo_path ? (links[person.photo_path] ?? null) : null;
  const { data: twoStepOn } = usesTwoStep
    ? await supabase.rpc("people_two_step_status", { p_user_id: person.user_id })
    : { data: false };
  // Step 6: the profile. Managers change it for themselves and anyone whose role they manage.
  const canEditProfile = staff && (person.user_id === me.user_id || roles.includes(person.role));
  const profile = staff ? await loadProfile(supabase, person.user_id) : null;

  return (
    <SchoolShell school={school} me={me} current="people" title={`${person.full_name}`} back={{ href: "/people", label: "Back to people" }}>
      {saved && <Toast message={saved} />}
      {staff && (canManage || photoUrl) && (
        <section aria-label="Photo" className={`${cardClass} mb-4 p-6`}>
          {canManage ? (
            <PhotoPicker
              name={person.full_name}
              currentUrl={photoUrl}
              save={setPersonPhoto.bind(null, person.user_id)}
              remove={removePersonPhoto.bind(null, person.user_id)}
              camera="environment"
            />
          ) : (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={photoUrl!} alt={`${person.full_name}'s photo`} width={160} height={160} className="mx-auto h-40 w-40 rounded-full object-cover" />
          )}
        </section>
      )}
      <dl className={`${cardClass} grid gap-3 sm:grid-cols-2`}>
        <div>
          <dt className="text-caption text-ink-muted">Role</dt>
          <dd className="text-body font-bold">{roleLabel[person.role]}</dd>
        </div>
        <div>
          <dt className="text-caption text-ink-muted">Signs in with</dt>
          <dd className="text-body font-bold [overflow-wrap:anywhere]">
            {person.email ?? (person.phone ? formatPhone(person.phone) : "")}
          </dd>
        </div>
        <div>
          <dt className="text-caption text-ink-muted">Account</dt>
          <dd className="text-body font-bold">
            {person.status === "disabled" ? "Switched off" : person.must_change_password ? "Not signed in yet" : "Active"}
          </dd>
        </div>
        {usesTwoStep && (
          <div>
            <dt className="text-caption text-ink-muted">Two-step sign-in</dt>
            <dd className="text-body font-bold">{twoStepOn ? "On" : "Not set up yet"}</dd>
          </div>
        )}
      </dl>

      {profile && (
        <>
          {profile.leads.length > 0 && (
            <>
              <SectionTitle>Class teacher of</SectionTitle>
              <div className={`${cardClass} flex flex-wrap gap-2`}>
                {profile.leads.map((c) => (
                  <Pill key={c} tone="brand">
                    {c}
                  </Pill>
                ))}
              </div>
            </>
          )}

          <SectionTitle
            action={
              canEditProfile && profile.subjects.length > 0 && profile.classes.length > 0 ? (
                <Sheet label="Assign a subject" title={`Give ${person.full_name} a subject`} triggerClass={chipButtonClass} icon={<PlusIcon className="h-4 w-4" />}>
                  <TeachingForm teacherId={person.user_id} subjects={profile.subjects} classes={profile.classes} />
                </Sheet>
              ) : undefined
            }
          >
            Teaches
          </SectionTitle>
          {profile.teaching.length === 0 ? (
            <p className={`${cardClass} text-body text-ink-muted`}>
              {!canEditProfile
                ? "No subjects given yet."
                : profile.subjects.length === 0
                  ? "No subjects yet. First set up the school's subjects in Settings, then give them theirs here."
                  : profile.classes.length === 0
                    ? "Set up this year's classes first (Settings, School year and classes)."
                    : "No subjects yet. Tap Assign a subject to give them one, with the classes they teach it in."}
            </p>
          ) : (
            <RowList>
              {profile.teaching.map((t) => (
                <Row
                  key={t.subjectId}
                  lead={
                    <IconTile tone="gold">
                      <ClassesIcon />
                    </IconTile>
                  }
                  title={t.subject}
                  detail={t.classes.join(", ")}
                  trail={
                    canEditProfile ? (
                      <Sheet label="Change" title={`${t.subject}: classes`} triggerClass={chipButtonClass}>
                        <TeachingForm
                          teacherId={person.user_id}
                          subjects={profile.subjects}
                          classes={profile.classes}
                          subject={{ id: t.subjectId, name: t.subject }}
                          chosen={t.classIds}
                        />
                        <div className="mt-6 border-t border-line pt-5">
                          <ActionButton
                            action={removeTeaching.bind(null, person.user_id, t.subjectId)}
                            label={`Take ${t.subject} away from them`}
                            pendingLabel="Removing…"
                            className={dangerButtonClass}
                          />
                        </div>
                      </Sheet>
                    ) : undefined
                  }
                />
              ))}
            </RowList>
          )}

          {canEditProfile && (
            <>
              <SectionTitle>Certificates and qualifications</SectionTitle>
              <RowList>
                <Row
                  href={`/people/${person.user_id}/records`}
                  lead={
                    <IconTile tone="purple">
                      <ShieldIcon />
                    </IconTile>
                  }
                  title={profile.records ? `${profile.records} on file` : "None added yet"}
                  detail="Private: only the proprietor and admins. Every look is recorded in the audit log."
                />
              </RowList>
            </>
          )}
          <div className="mt-6" />
        </>
      )}

      {canManage ? (
        // A parent's or student's role never changes; their record is on the Students pages.
        <PersonControls
          person={person}
          roles={isFamilyRole(person.role) ? [] : staffRolesFor(me.role)}
          twoStepOn={twoStepOn === true}
        />
      ) : (
        <p className="mt-6 text-body text-ink-muted">
          {person.user_id === me.user_id
            ? "This is your own account."
            : "Only the proprietor can change this account."}
        </p>
      )}
    </SchoolShell>
  );
}

type Client = Awaited<ReturnType<typeof requireMember>>["supabase"];

/** The profile: classes they lead, what they teach, and how many certificates are on file (no titles, nothing logged). */
async function loadProfile(supabase: Client, userId: string) {
  const { data: year } = await supabase.from("academic_year").select("id").eq("is_current", true).maybeSingle();
  const [{ data: classRows }, { data: subjectRows }, { data: teachingRows }, { data: counts }] = await Promise.all([
    year
      ? supabase.from("class").select("id, level, arm, class_teacher_id").eq("academic_year_id", year.id).order("level").order("arm")
      : Promise.resolve({ data: [] }),
    supabase.from("subject").select("id, name").order("name"),
    supabase.from("teaching").select("subject_id, class_id").eq("teacher_id", userId),
    supabase.rpc("staff_record_counts"),
  ]);
  const classes = (classRows as { id: string; level: Level; arm: string; class_teacher_id: string | null }[] | null) ?? [];
  const subjects = (subjectRows as { id: string; name: string }[] | null) ?? [];
  const byClass = new Map(classes.map((c) => [c.id, c]));
  const byName = new Map(subjects.map((s) => [s.id, s.name]));
  const rows: TeachingRow[] = ((teachingRows as { subject_id: string; class_id: string }[] | null) ?? [])
    .filter((t) => byClass.has(t.class_id) && byName.has(t.subject_id))
    .map((t) => {
      const c = byClass.get(t.class_id)!;
      return { subject_id: t.subject_id, subject: byName.get(t.subject_id)!, class_id: t.class_id, level: c.level, arm: c.arm };
    });
  return {
    leads: classes.filter((c) => c.class_teacher_id === userId).map((c) => classLabel(c.level, c.arm)),
    classes: classes.map((c) => ({ id: c.id, label: classLabel(c.level, c.arm) })),
    subjects,
    teaching: groupTeaching(rows),
    records: ((counts as { user_id: string; records: number }[] | null) ?? []).find((c) => c.user_id === userId)?.records ?? 0,
  };
}
