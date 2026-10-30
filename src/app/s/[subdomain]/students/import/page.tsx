import Link from "next/link";
import { EmptyState } from "@/components/app";
import { Suspense } from "react";
import { Bone, Loading } from "@/components/skeleton";
import { cardClass, primaryButtonClass } from "@/components/ui";
import { SchoolShell } from "../../school-shell";
import { currentClasses, requireRecordsManager } from "../records";
import { ImportFlow } from "./import-flow";

export default function ImportPage(props: PageProps<"/s/[subdomain]/students/import">) {
  return (
    <Suspense
      fallback={
        <Loading label="Loading the import">
          <div className="app-hero h-48" />
          <div className="mx-auto -mt-16 w-full max-w-3xl px-4 sm:px-6 lg:px-10">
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
    <SchoolShell school={school} me={me} current="students" title="Import students from a spreadsheet" back={{ href: "/students", label: "Back to students" }} subtitle="Add a whole register at once: students, their classes and their parents.">
      {classes.length === 0 ? (
        <div className={cardClass}>
          <EmptyState title="First, your classes" action={<Link href="/classes" className={primaryButtonClass}>Set up classes</Link>}>
            The import puts each student in one of them.
          </EmptyState>
        </div>
      ) : (
        <ImportFlow />
      )}
    </SchoolShell>
  );
}
