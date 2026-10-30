import Link from "next/link";
import { EmptyState } from "@/components/app";
import { Suspense } from "react";
import { Bone, FormSkeleton, Loading } from "@/components/skeleton";
import { cardClass, primaryButtonClass } from "@/components/ui";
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
          <div className="app-hero h-48" />
          <div className="mx-auto -mt-16 w-full max-w-3xl px-4 sm:px-6 lg:px-10">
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
    <SchoolShell school={school} me={me} current="students" title="Add a student" back={{ href: "/students", label: "Back to students" }}>
      {classes.length === 0 ? (
        <div className={cardClass}>
          <EmptyState title="First, your classes" action={<Link href="/classes" className={primaryButtonClass}>Set up classes</Link>}>
            Each student goes into a class.
          </EmptyState>
        </div>
      ) : (
        <>
          <div className={cardClass}>
            <StudentForm
              action={addStudent}
              classes={classes.map((c) => ({ id: c.id, label: classLabel(c.level, c.arm) }))}
              initial={{ full_name: "", admission_no: "", class_id: "", gender: "", date_of_birth: "", admission_date: "" }}
              submitLabel="Add student"
              />
          </div>
        </>
      )}
    </SchoolShell>
  );
}
