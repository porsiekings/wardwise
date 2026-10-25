import Link from "next/link";
import { Suspense } from "react";
import { Bone, Loading } from "@/components/skeleton";
import { textButtonClass } from "@/components/ui";
import { SchoolShell } from "../../school-shell";
import { currentClasses, requireRecordsManager } from "../records";
import { ImportFlow } from "./import-flow";

export default function ImportPage(props: PageProps<"/s/[subdomain]/students/import">) {
  return (
    <Suspense
      fallback={
        <Loading label="Loading the import">
          <div className="h-28 bg-line motion-safe:animate-pulse" />
          <div className="mx-auto mt-10 w-full max-w-2xl px-4 sm:px-6">
            <Bone className="h-7 w-64" />
            <Bone className="mt-6 h-36 w-full rounded-[12px]" />
            <Bone className="mt-6 h-36 w-full rounded-[12px]" />
          </div>
        </Loading>
      }
    >
      <Import params={props.params} />
    </Suspense>
  );
}

async function Import({ params }: { params: Promise<{ subdomain: string }> }) {
  const { subdomain } = await params;
  const { supabase, me, school } = await requireRecordsManager(subdomain);
  const { classes } = await currentClasses(supabase);

  return (
    <SchoolShell school={school} me={me} current="students">
      <Link href="/students" className={`${textButtonClass} -ml-2 self-start font-normal`}>
        Back to students
      </Link>
      <h1 className="text-title font-bold">Import students from a spreadsheet</h1>
      <p className="mt-2 text-body text-ink-muted">
        Add a whole register at once: students, their classes and their parents.
      </p>
      {classes.length === 0 ? (
        <p className="mt-6 rounded-[12px] bg-surface p-6 text-body">
          First add your classes on the{" "}
          <Link href="/classes" className="font-bold underline underline-offset-4">
            Classes
          </Link>{" "}
          page. The import puts each student in one of them.
        </p>
      ) : (
        <ImportFlow />
      )}
    </SchoolShell>
  );
}
