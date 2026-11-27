import { Suspense } from "react";
import { ActionButton } from "@/components/action-button";
import { EmptyState, IconTile, Row, RowList, SectionTitle } from "@/components/app";
import { Sheet, Toast } from "@/components/app-client";
import { ClassesIcon, EditIcon } from "@/components/icons";
import { Bone, Loading } from "@/components/skeleton";
import { cardClass, chipButtonClass, dangerButtonClass, primaryButtonClass } from "@/components/ui";
import { removeSubject, startSubjects } from "../../people/profile-actions";
import { SubjectForm } from "../../people/profile-forms";
import { SchoolShell } from "../../school-shell";
import { requireRecordsManager } from "../../students/records";

// The school's own subject list (step 6). Teachers are given subjects on their profile.
export default function SubjectsPage(props: PageProps<"/s/[subdomain]/settings/subjects">) {
  return (
    <Suspense
      fallback={
        <Loading label="Loading the subjects">
          <div className="app-hero h-48" />
          <div className="mx-auto -mt-16 w-full max-w-3xl px-4 sm:px-6 lg:px-10">
            <Bone className="h-72 w-full rounded-[28px]" />
          </div>
        </Loading>
      }
    >
      <Subjects params={props.params} searchParams={props.searchParams} />
    </Suspense>
  );
}

const SAVED: Record<string, string> = {
  added: "Subject added.",
  renamed: "Subject renamed. It shows with the new name everywhere.",
  removed: "Subject removed, and from everyone who taught it.",
};

async function Subjects({
  params,
  searchParams,
}: {
  params: Promise<{ subdomain: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [{ subdomain }, query] = await Promise.all([params, searchParams]);
  const { supabase, me, school } = await requireRecordsManager(subdomain);
  const [{ data: subjectRows }, { data: teachingRows }] = await Promise.all([
    supabase.from("subject").select("id, name").order("name"),
    supabase.from("teaching").select("subject_id, teacher_id"),
  ]);
  const subjects = (subjectRows as { id: string; name: string }[] | null) ?? [];
  const teaching = (teachingRows as { subject_id: string; teacher_id: string }[] | null) ?? [];
  const teachers = (id: string) => new Set(teaching.filter((t) => t.subject_id === id).map((t) => t.teacher_id)).size;
  const saved =
    query.saved === "started"
      ? `${Number(query.count) || 0} subjects added. Rename or remove any you don't teach.`
      : typeof query.saved === "string"
        ? SAVED[query.saved]
        : undefined;

  return (
    <SchoolShell
      school={school}
      me={me}
      current="settings"
      title="Subjects"
      subtitle="The subjects your school teaches. Give teachers their subjects on their profile, under People."
      back={{ href: "/settings", label: "Back to settings" }}
    >
      {saved && <Toast message={saved} />}

      {subjects.length === 0 ? (
        <div className={cardClass}>
          <EmptyState
            title="No subjects yet"
            icon={<ClassesIcon />}
            action={
              <ActionButton action={startSubjects} label="Start with the usual subjects" pendingLabel="Adding…" className={primaryButtonClass} />
            }
          >
            Start with the usual Nigerian secondary subjects (JSS and SSS), then rename or remove any you don&apos;t teach.
          </EmptyState>
        </div>
      ) : (
        <>
          <SectionTitle>{`${subjects.length} ${subjects.length === 1 ? "subject" : "subjects"}`}</SectionTitle>
          <RowList>
            {subjects.map((s) => {
              const n = teachers(s.id);
              return (
                <Row
                  key={s.id}
                  lead={
                    <IconTile tone={n ? "brand" : "grey"}>
                      <ClassesIcon />
                    </IconTile>
                  }
                  title={s.name}
                  detail={n ? `${n} ${n === 1 ? "teacher" : "teachers"}` : "Nobody teaches it yet"}
                  trail={
                    // One button per row, so the name keeps its room on a phone.
                    <Sheet label="Change" title={s.name} triggerClass={chipButtonClass} icon={<EditIcon className="h-4 w-4" />}>
                      <SubjectForm subjectId={s.id} name={s.name} />
                      <div className="mt-6 border-t border-line pt-5">
                        <p className="text-body font-bold">Remove {s.name}</p>
                        <p className="mt-1 text-body text-ink-muted">
                          {n
                            ? `${n} ${n === 1 ? "teacher teaches" : "teachers teach"} it. Removing it takes it away from them too.`
                            : "It will no longer be on the list."}
                        </p>
                        <div className="mt-3">
                          <ActionButton action={removeSubject.bind(null, s.id)} label={`Remove ${s.name}`} pendingLabel="Removing…" className={dangerButtonClass} />
                        </div>
                      </div>
                    </Sheet>
                  }
                />
              );
            })}
          </RowList>
        </>
      )}

      <SectionTitle>Add a subject</SectionTitle>
      <section className={cardClass}>
        <SubjectForm />
      </section>
    </SchoolShell>
  );
}
