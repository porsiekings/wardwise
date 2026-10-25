import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Bone, FormSkeleton, Loading } from "@/components/skeleton";
import { textButtonClass } from "@/components/ui";
import { classLabel, type StudentRecord } from "@/lib/students";
import { SchoolShell } from "../../../school-shell";
import { updateStudent } from "../../actions";
import { currentClasses, requireRecordsManager } from "../../records";
import { StudentForm } from "../../student-form";

export default function EditStudentPage(props: PageProps<"/s/[subdomain]/students/[studentId]/edit">) {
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
      <EditStudent params={props.params} />
    </Suspense>
  );
}

async function EditStudent({ params }: { params: Promise<{ subdomain: string; studentId: string }> }) {
  const { subdomain, studentId } = await params;
  const { supabase, me, school } = await requireRecordsManager(subdomain);
  if (!/^[0-9a-f-]{36}$/.test(studentId)) notFound();
  // Opening the edit form is a look at the full record too, so it is logged the same way.
  const [{ data, error }, { classes }] = await Promise.all([
    supabase.rpc("student_view", { p_student_id: studentId }),
    currentClasses(supabase),
  ]);
  if (error?.code === "P0002" || (!error && !data)) notFound();
  if (error) throw new Error("The student's record could not be loaded.");
  const s = data as StudentRecord;
  // A student in last year's class still shows it, so saving doesn't silently move them.
  const options = classes.map((c) => ({ id: c.id, label: classLabel(c.level, c.arm) }));
  if (s.class_id && !options.some((o) => o.id === s.class_id)) {
    options.unshift({ id: s.class_id, label: s.class_label ?? "Earlier class" });
  }

  return (
    <SchoolShell school={school} me={me} current="students">
      <Link href={`/students/${s.id}`} className={`${textButtonClass} -ml-2 self-start font-normal`}>
        Back to {s.full_name}
      </Link>
      <h1 className="text-title font-bold">Edit details</h1>
      <StudentForm
        action={updateStudent.bind(null, s.id)}
        classes={options}
        initial={{
          full_name: s.full_name,
          admission_no: s.admission_no,
          class_id: s.class_id ?? "",
          gender: s.gender ?? "",
          date_of_birth: s.date_of_birth ?? "",
          admission_date: s.admission_date ?? "",
        }}
        submitLabel="Save details"
      />
    </SchoolShell>
  );
}
