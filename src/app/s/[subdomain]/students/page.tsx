import Link from "next/link";
import { Suspense } from "react";
import { EmptyState } from "@/components/app";
import { CameraIcon, PlusIcon, PrintIcon, StudentsIcon, UploadIcon } from "@/components/icons";
import { Bone, Loading } from "@/components/skeleton";
import { cardClass, chipButtonClass } from "@/components/ui";
import { signStudentPhotos } from "@/lib/supabase/admin";
import { heroButtonClass, SchoolShell } from "../school-shell";
import { currentClasses, requireRecordsManager } from "./records";
import { readListQuery, StudentList, StudentSearch, type Found } from "./student-list";

export default function StudentsPage(props: PageProps<"/s/[subdomain]/students">) {
  return (
    <Suspense fallback={<StudentsSkeleton />}>
      <Students params={props.params} searchParams={props.searchParams} />
    </Suspense>
  );
}

async function Students({
  params,
  searchParams,
}: {
  params: Promise<{ subdomain: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [{ subdomain }, raw] = await Promise.all([params, searchParams]);
  const { supabase, me, school } = await requireRecordsManager(subdomain);
  const { year, classes } = await currentClasses(supabase);
  const query = readListQuery(raw, classes);

  // Finds by name, admission number, class or a parent's phone number (FR-3.5).
  const { data, error } = await supabase.rpc("students_find", {
    p_query: query.q || null,
    p_class_id: query.classId || null,
    p_status: query.status === "all" ? null : query.status,
  });
  const found = (data as Found[] | null) ?? [];
  const photos = await signStudentPhotos(found.map((s) => s.photo_path ?? ""));
  // Step 9: children's photos sent by parents, waiting for the school.
  const { data: waitingData } = await supabase.rpc("photo_requests_waiting");
  const photosWaiting = ((waitingData as unknown[] | null) ?? []).length;

  return (
    <SchoolShell
      school={school}
      me={me}
      current="students"
      wide
      title="Students"
      actions={
        <>
          {photosWaiting > 0 && (
            <Link href="/students/photos" className={heroButtonClass} aria-label={`Photos to approve: ${photosWaiting}`}>
              <CameraIcon className="h-5 w-5" />
              <span aria-hidden>{photosWaiting}</span>
              <span className="hidden sm:inline">to approve</span>
            </Link>
          )}
          <Link href="/students/import" className={heroButtonClass} aria-label="Import from a spreadsheet">
            <UploadIcon className="h-5 w-5" />
            <span className="hidden sm:inline">Import</span>
          </Link>
          <Link href="/students/new" className={heroButtonClass} aria-label="Add a student">
            <PlusIcon className="h-5 w-5" />
            <span className="hidden sm:inline">Add a student</span>
          </Link>
        </>
      }
      hero={<StudentSearch query={query} classes={classes} />}
    >
      {error ? (
        <p role="alert" className={`${cardClass} text-danger-ink`}>
          Students could not be loaded. Check your internet connection and refresh the page.
        </p>
      ) : (
        <div className="grid items-start gap-5 xl:grid-cols-[minmax(360px,440px)_1fr]">
          <div className="min-w-0">
            <StudentList found={found} photos={photos} query={query} hasYear={!!year} />
            {found.length > 0 && (
              <p className="mt-3 px-1">
                <a
                  href={`/students/export?${new URLSearchParams({ ...(query.classId ? { class: query.classId } : {}), status: query.status }).toString()}`}
                  className={chipButtonClass}
                >
                  <PrintIcon className="h-5 w-5" />
                  Download this list (Excel)
                </a>
              </p>
            )}
          </div>
          {/* Wide screens: the record opens here, beside the list. */}
          {found.length > 0 && (
            <div className={`${cardClass} sticky top-6 hidden xl:block`}>
              <EmptyState title="Choose a student" icon={<StudentsIcon />}>
                Their details, parents and ID card show here.
              </EmptyState>
            </div>
          )}
        </div>
      )}
    </SchoolShell>
  );
}

function StudentsSkeleton() {
  return (
    <Loading label="Loading students">
      <div className="app-hero h-64" />
      <div className="mx-auto -mt-16 w-full max-w-6xl px-4 sm:px-6 lg:px-10">
        <Bone className="h-[520px] w-full rounded-[24px] xl:w-[440px]" />
      </div>
    </Loading>
  );
}
