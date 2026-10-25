import { redirect } from "next/navigation";
import { Suspense } from "react";
import { Bone, CardListSkeleton, Loading } from "@/components/skeleton";
import { cardClass } from "@/components/ui";
import { classLabel, type Level } from "@/lib/students";
import { signStudentPhotos } from "@/lib/supabase/admin";
import { requireMember, schoolOrNotFound } from "../member";
import { SchoolShell } from "../school-shell";
import { Avatar } from "../students/parts";

type Pupil = { id: string; full_name: string; admission_no: string; photo_path: string | null; class_id: string };

export default function MyClassPage(props: PageProps<"/s/[subdomain]/my-class">) {
  return (
    <Suspense
      fallback={
        <Loading label="Loading your class">
          <div className="h-28 bg-line motion-safe:animate-pulse" />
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
    <SchoolShell school={school} me={me} current="my-class">
      <h1 className="text-title font-bold">My class</h1>
      {classes.length === 0 ? (
        <p className={`${cardClass} mt-6 text-body`}>
          You&apos;re not a class teacher this school year yet. Your school admin chooses class teachers on the Classes
          page.
        </p>
      ) : (
        classes.map((c) => {
          const list = pupils.filter((p) => p.class_id === c.id);
          return (
            <section key={c.id} className="mt-6">
              <h2 className="text-heading font-bold">
                {classLabel(c.level, c.arm)}{" "}
                <span className="font-normal text-ink-muted">
                  ({list.length === 1 ? "1 student" : `${list.length} students`})
                </span>
              </h2>
              {list.length === 0 ? (
                <p className={`${cardClass} mt-3 text-body`}>No students in this class yet.</p>
              ) : (
                <ul className="mt-3 grid gap-3 sm:grid-cols-2">
                  {list.map((p) => (
                    <li key={p.id} className={`${cardClass} flex items-center gap-3`}>
                      <Avatar name={p.full_name} url={p.photo_path ? photos[p.photo_path] : null} />
                      <span className="min-w-0">
                        <span className="block text-body font-bold [overflow-wrap:anywhere]">{p.full_name}</span>
                        <span className="block text-caption text-ink-muted">{p.admission_no}</span>
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          );
        })
      )}
    </SchoolShell>
  );
}
