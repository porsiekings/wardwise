import Link from "next/link";
import { Suspense } from "react";
import { Bone, FormSkeleton, Loading } from "@/components/skeleton";
import { textButtonClass } from "@/components/ui";
import { classLabel } from "@/lib/students";
import { SchoolShell } from "../../school-shell";
import { addStudent } from "../actions";
import { currentClasses, requireRecordsManager } from "../records";
import { StudentForm } from "../student-form";

export default function NewStudentPage(props: PageProps<"/s/[subdomain]/students/new">) {
  return (
    <Suspense
      fallback={
        <Loading label="Loading the form">
          <div className="h-28 bg-line motion-safe:animate-pulse" />
          <div className="mx-auto mt-10 w-full max-w-2xl px-4 sm:px-6">
            <Bone className="h-7 w-48" />
            <FormSkeleton fields={5} />
          </div>
        </Loading>
      }
    >
      <NewStudent params={props.params} />
    </Suspense>
  );
}

async function NewStudent({ params }: { params: Promise<{ subdomain: string }> }) {
  const { subdomain } = await params;
  const { supabase, me, school } = await requireRecordsManager(subdomain);
  const { classes } = await currentClasses(supabase);

  return (
    <SchoolShell school={school} me={me} current="students">
      <Link href="/students" className={`${textButtonClass} -ml-2 self-start font-normal`}>
        Back to students
      </Link>
      <h1 className="text-title font-bold">Add a student</h1>
      {classes.length === 0 ? (
        <p className="mt-6 rounded-[12px] bg-surface p-6 text-body">
          First add your classes on the{" "}
          <Link href="/classes" className="font-bold underline underline-offset-4">
            Classes
          </Link>{" "}
          page.
        </p>
      ) : (
        <>
          <p className="mt-2 text-body text-ink-muted">You&apos;ll add their parents on the next page.</p>
          <StudentForm
            action={addStudent}
            classes={classes.map((c) => ({ id: c.id, label: classLabel(c.level, c.arm) }))}
            initial={{ full_name: "", admission_no: "", class_id: "", gender: "", date_of_birth: "", admission_date: "" }}
            submitLabel="Add student"
          />
        </>
      )}
    </SchoolShell>
  );
}
