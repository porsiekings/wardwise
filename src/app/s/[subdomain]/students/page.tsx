import Link from "next/link";
import { Suspense } from "react";
import { Bone, CardListSkeleton, Loading } from "@/components/skeleton";
import { cardLinkClass, inputClass, primaryButtonClass, secondaryButtonClass } from "@/components/ui";
import { classLabel, statusLabel, STATUSES, type StudentStatus } from "@/lib/students";
import { signStudentPhotos } from "@/lib/supabase/admin";
import { SchoolShell } from "../school-shell";
import { Avatar } from "./parts";
import { currentClasses, requireRecordsManager } from "./records";

type Found = {
  id: string;
  admission_no: string;
  full_name: string;
  class_label: string | null;
  status: StudentStatus;
  photo_path: string | null;
};

export default function StudentsPage(props: PageProps<"/s/[subdomain]/students">) {
  return (
    <Suspense
      fallback={
        <Loading label="Loading students">
          <div className="h-28 bg-line motion-safe:animate-pulse" />
          <div className="mx-auto mt-10 w-full max-w-2xl px-4 sm:px-6">
            <Bone className="h-7 w-40" />
            <Bone className="mt-6 h-36 w-full rounded-[12px]" />
            <CardListSkeleton count={5} cardHeight="h-[80px]" />
          </div>
        </Loading>
      }
    >
      <Students params={props.params} searchParams={props.searchParams} />
    </Suspense>
  );
}

const one = (v: string | string[] | undefined) => (typeof v === "string" ? v : "");

async function Students({
  params,
  searchParams,
}: {
  params: Promise<{ subdomain: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [{ subdomain }, query] = await Promise.all([params, searchParams]);
  const { supabase, me, school } = await requireRecordsManager(subdomain);
  const { year, classes } = await currentClasses(supabase);

  const q = one(query.q).trim().slice(0, 80);
  const classId = classes.some((c) => c.id === one(query.class)) ? one(query.class) : "";
  const status = one(query.status) === "all" ? "all" : (STATUSES as readonly string[]).includes(one(query.status))
    ? (one(query.status) as StudentStatus)
    : "active";

  // Finds by name, admission number, class or a parent's phone number (FR-3.5).
  const { data, error } = await supabase.rpc("students_find", {
    p_query: q || null,
    p_class_id: classId || null,
    p_status: status === "all" ? null : status,
  });
  const found = (data as Found[] | null) ?? [];
  const photos = await signStudentPhotos(found.map((s) => s.photo_path ?? ""));
  const searching = q !== "" || classId !== "" || status !== "active";

  return (
    <SchoolShell school={school} me={me} current="students">
      <h1 className="text-title font-bold">Students</h1>
      <div className="mt-4 flex flex-col gap-3 sm:flex-row">
        <Link href="/students/new" className={`${primaryButtonClass} sm:w-auto`}>
          Add a student
        </Link>
        <Link href="/students/import" className={`${secondaryButtonClass} sm:w-auto`}>
          Import from a spreadsheet
        </Link>
      </div>

      <form role="search" className="mt-6 grid gap-3 rounded-[12px] bg-surface p-4 shadow-sm sm:grid-cols-2">
        <label className="block text-body font-bold sm:col-span-2">
          Find a student
          <input
            type="search"
            name="q"
            defaultValue={q}
            placeholder="Name, admission number or parent's phone"
            className={inputClass}
          />
        </label>
        <label className="block text-body font-bold">
          Class
          <select name="class" defaultValue={classId} className={inputClass}>
            <option value="">All classes</option>
            {classes.map((c) => (
              <option key={c.id} value={c.id}>
                {classLabel(c.level, c.arm)}
              </option>
            ))}
          </select>
        </label>
        <label className="block text-body font-bold">
          Status
          <select name="status" defaultValue={status} className={inputClass}>
            {STATUSES.map((s) => (
              <option key={s} value={s}>
                {statusLabel[s]}
              </option>
            ))}
            <option value="all">Everyone</option>
          </select>
        </label>
        <button type="submit" className={`${primaryButtonClass} sm:col-span-2`}>
          Search
        </button>
      </form>

      {error ? (
        <p role="alert" className="mt-6 rounded-[6px] bg-danger-tint px-4 py-3 text-body text-danger-ink">
          Students could not be loaded. Check your internet connection and refresh the page.
        </p>
      ) : !year ? (
        <p className="mt-6 rounded-[12px] bg-surface p-6 text-body">
          First set up the school year and its classes on the <Link href="/classes" className="font-bold underline underline-offset-4">Classes</Link> page.
        </p>
      ) : found.length === 0 ? (
        <p className="mt-6 rounded-[12px] bg-surface p-6 text-body">
          {searching
            ? "No students match. Try part of the name, the full admission number, or another class."
            : "No students yet. Add them one by one, or import your register from a spreadsheet."}
        </p>
      ) : (
        <>
          <p className="mt-6 text-body text-ink-muted" aria-live="polite">
            {found.length === 300 ? "Showing the first 300. Search to narrow it down." : `${found.length} found`}
          </p>
          <ul className="mt-3 space-y-3">
            {found.map((s) => (
              <li key={s.id}>
                <Link href={`/students/${s.id}`} className={`${cardLinkClass} flex items-center gap-3`}>
                  <Avatar name={s.full_name} url={s.photo_path ? photos[s.photo_path] : null} />
                  <span className="min-w-0 flex-1">
                    <span className="block text-body font-bold [overflow-wrap:anywhere]">{s.full_name}</span>
                    <span className="block text-caption text-ink-muted">
                      {s.class_label ?? "No class"} · {s.admission_no}
                    </span>
                  </span>
                  {s.status !== "active" && (
                    <span className="rounded-[6px] bg-surface-sunk px-2 text-caption font-bold text-ink">
                      {statusLabel[s.status]}
                    </span>
                  )}
                </Link>
              </li>
            ))}
          </ul>
        </>
      )}
    </SchoolShell>
  );
}
