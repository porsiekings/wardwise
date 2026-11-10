import { redirect } from "next/navigation";
import { EmptyState, Row, RowList, SectionTitle } from "@/components/app";
import { ClassesIcon, StudentsIcon } from "@/components/icons";
import { Suspense } from "react";
import { Bone, CardListSkeleton, Loading } from "@/components/skeleton";
import { cardClass } from "@/components/ui";
import { classLabel, type Level } from "@/lib/students";
import { signStudentPhotos } from "@/lib/supabase/admin";
import { requireMember, schoolOrNotFound } from "../member";
import Link from "next/link";
import { ChartIcon } from "@/components/icons";
import { heroButtonClass, SchoolShell } from "../school-shell";
import { Avatar } from "../students/parts";

type Pupil = { id: string; full_name: string; admission_no: string; photo_path: string | null; class_id: string };

export default function MyClassPage(props: PageProps<"/s/[subdomain]/my-class">) {
  return (
    <Suspense
      fallback={
        <Loading label="Loading your class">
          <div className="app-hero h-48" />
          <div className="mx-auto mt-10 w-full max-w-2xl px-4 sm:px-6">
            <Bone className="h-7 w-40" />
            <CardListSkeleton count={6} cardHeight="h-[80px]" />
          </div>
        </Loading>
      }
    >
      <MyClass params={props.params} />
    </Suspense>
  );
}

// A class teacher's list: names, photos or initials, admission numbers (PRD 6.2 "View class").
// The database's access rules return only the students in classes this teacher leads,
// and never their parents' details.
async function MyClass({ params }: { params: Promise<{ subdomain: string }> }) {
  const { subdomain } = await params;
  const school = await schoolOrNotFound(subdomain);
  const { supabase, me } = await requireMember(subdomain);
  if (me.role !== "teacher") redirect("/home");

  const { data: classRows } = await supabase
    .from("class")
    .select("id, level, arm, academic_year!inner(is_current)")
    .eq("class_teacher_id", me.user_id)
    .eq("academic_year.is_current", true)
    .order("level")
    .order("arm");
  const classes = (classRows as { id: string; level: Level; arm: string }[] | null) ?? [];
  const { data } = classes.length
    ? await supabase
        .from("student")
        .select("id, full_name, admission_no, photo_path, class_id")
        .in("class_id", classes.map((c) => c.id))
        .eq("status", "active")
        .order("full_name")
    : { data: [] };
  const pupils = (data as Pupil[] | null) ?? [];
  const photos = await signStudentPhotos(pupils.map((p) => p.photo_path ?? ""));

  return (
    <SchoolShell
      school={school}
      me={me}
      current="my-class"
      title="My class"
      actions={
        classes.length ? (
          <Link href={`/reports?class=${classes[0].id}`} className={heroButtonClass}>
            <ChartIcon className="h-5 w-5" />
            Class report
          </Link>
        ) : undefined
      }
      subtitle={classes.length ? classes.map((c) => classLabel(c.level, c.arm)).join(", ") : undefined}
    >
      {classes.length === 0 ? (
        <div className={cardClass}>
          <EmptyState title="No class yet" icon={<ClassesIcon />}>
            Your school admin chooses class teachers on the Classes page.
          </EmptyState>
        </div>
      ) : (
        classes.map((c, ci) => {
          const list = pupils.filter((p) => p.class_id === c.id);
          const heading = `${classLabel(c.level, c.arm)} · ${list.length === 1 ? "1 student" : `${list.length} students`}`;
          return (
            <section key={c.id}>
              {ci === 0 ? <h2 className="sr-only">{heading}</h2> : <SectionTitle>{heading}</SectionTitle>}
              {list.length === 0 ? (
                <div className={cardClass}>
                  <EmptyState title="No students in this class yet" icon={<StudentsIcon />} />
                </div>
              ) : (
                <RowList>
                  {ci === 0 && (
                    <li className="px-3 pb-1 pt-2 text-caption font-bold text-ink-muted" aria-hidden>
                      {heading}
                    </li>
                  )}
                  {list.map((p, i) => (
                    <Row
                      key={p.id}
                      lead={<Avatar name={p.full_name} url={p.photo_path ? photos[p.photo_path] : null} tone={i} />}
                      title={p.full_name}
                      detail={p.admission_no}
                    />
                  ))}
                </RowList>
              )}
            </section>
          );
        })
      )}
    </SchoolShell>
  );
}
