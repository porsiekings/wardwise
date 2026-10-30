import Link from "next/link";
import { EmptyState, Pill } from "@/components/app";
import { ChevronIcon, SearchIcon, StudentsIcon, UploadIcon } from "@/components/icons";
import { cardClass, pressClass, primaryButtonClass } from "@/components/ui";
import { classLabel, statusLabel, type ClassRow, type StudentStatus } from "@/lib/students";
import { LiveSearch } from "./live-search";
import { Avatar } from "./parts";

export type Found = {
  id: string;
  admission_no: string;
  full_name: string;
  class_label: string | null;
  status: StudentStatus;
  photo_path: string | null;
};

export type ListQuery = { q: string; classId: string; status: StudentStatus | "all" };

/** The address of the students list with these filters (empty ones left out). */
export function listHref(path: string, query: ListQuery, change: Partial<ListQuery> = {}) {
  const next = { ...query, ...change };
  const params = new URLSearchParams();
  if (next.q) params.set("q", next.q);
  if (next.classId) params.set("class", next.classId);
  if (next.status !== "active") params.set("status", next.status);
  return params.size ? `${path}?${params}` : path;
}

const chip = `inline-flex min-h-12 shrink-0 items-center whitespace-nowrap rounded-full border px-4 font-bold ${pressClass}`;

/** The search box and class chips that sit in the coloured header. */
export function StudentSearch({ query, classes }: { query: ListQuery; classes: ClassRow[] }) {
  const on = "border-white bg-white text-brand";
  const off = "border-white/35 bg-white/10 text-white hover:bg-white/20";
  return (
    <>
      <form role="search" action="/students" className="relative">
        <label className="sr-only" htmlFor="student-search">
          Find a student
        </label>
        <LiveSearch id="student-search" defaultValue={query.q} />
        {query.classId && <input type="hidden" name="class" value={query.classId} />}
        {query.status !== "active" && <input type="hidden" name="status" value={query.status} />}
      </form>
      <nav aria-label="Filter by class" className="-mx-4 mt-3 overflow-x-auto px-4 [scrollbar-width:none] sm:mx-0 sm:px-0 [&::-webkit-scrollbar]:hidden">
        <ul className="flex gap-2 pb-1">
          <li>
            <Link href={listHref("/students", query, { classId: "" })} aria-current={!query.classId ? "true" : undefined} className={`${chip} ${!query.classId ? on : off}`}>
              All classes
            </Link>
          </li>
          {classes.map((c) => (
            <li key={c.id}>
              <Link
                href={listHref("/students", query, { classId: c.id })}
                aria-current={query.classId === c.id ? "true" : undefined}
                className={`${chip} ${query.classId === c.id ? on : off}`}
              >
                {classLabel(c.level, c.arm)}
              </Link>
            </li>
          ))}
          <li className="ml-1 border-l border-white/30 pl-3">
            <Link
              href={listHref("/students", query, { status: query.status === "all" ? "active" : "all" })}
              aria-current={query.status === "all" ? "true" : undefined}
              className={`${chip} ${query.status === "all" ? on : off}`}
            >
              Include leavers
            </Link>
          </li>
        </ul>
      </nav>
    </>
  );
}

/** The list of students, grouped by the first letter of their name. */
export function StudentList({
  found,
  photos,
  query,
  selectedId,
  hasYear,
}: {
  found: Found[];
  photos: Record<string, string>;
  query: ListQuery;
  selectedId?: string;
  hasYear: boolean;
}) {
  const searching = query.q !== "" || query.classId !== "" || query.status !== "active";
  if (!hasYear) {
    return (
      <div className={cardClass}>
        <EmptyState
          title="First, the school year"
          icon={<StudentsIcon />}
          action={
            <Link href="/classes" className={primaryButtonClass}>
              Set up classes
            </Link>
          }
        >
          Students belong to a class, and classes to a school year.
        </EmptyState>
      </div>
    );
  }
  if (found.length === 0) {
    return (
      <div className={cardClass}>
        <EmptyState
          title={searching ? "No one found" : "No students yet"}
          icon={searching ? <SearchIcon /> : <StudentsIcon />}
          action={
            searching ? undefined : (
              <Link href="/students/import" className={primaryButtonClass}>
                <UploadIcon className="h-5 w-5" />
                Import your register
              </Link>
            )
          }
        >
          {searching
            ? "No students match. Try part of the name, the full admission number, or a parent's phone."
            : "Add them one by one with the + button, or import your register from a spreadsheet."}
        </EmptyState>
      </div>
    );
  }

  const groups: [string, Found[]][] = [];
  for (const s of [...found].sort((a, b) => a.full_name.localeCompare(b.full_name))) {
    const letter = s.full_name[0]?.toUpperCase() ?? "#";
    const last = groups[groups.length - 1];
    if (last && last[0] === letter) last[1].push(s);
    else groups.push([letter, [s]]);
  }
  const keep = listHref("", query);

  return (
    <div className={`${cardClass} p-2`}>
      <p className="px-3 pb-1 pt-2 text-caption font-bold text-ink-muted" aria-live="polite">
        {found.length === 300 ? "The first 300. Search to narrow it down." : `${found.length} ${found.length === 1 ? "student" : "students"}`}
      </p>
      {groups.map(([letter, list]) => (
        <section key={letter} aria-label={letter}>
          <h3 className="sticky top-0 z-10 rounded-[10px] bg-surface-sunk/95 px-3 py-1.5 text-caption font-bold text-ink-muted backdrop-blur">
            {letter}
          </h3>
          <ul>
            {list.map((s) => {
              const i = found.indexOf(s);
              const selected = s.id === selectedId;
              return (
                <li key={s.id}>
                  <Link
                    href={`/students/${s.id}${keep}`}
                    aria-current={selected ? "page" : undefined}
                    className={`flex min-h-[68px] items-center gap-3.5 rounded-[18px] px-3 py-2 ${pressClass} ${
                      selected ? "bg-brand-tint" : "hover:bg-surface-sunk"
                    }`}
                  >
                    <Avatar name={s.full_name} url={s.photo_path ? photos[s.photo_path] : null} tone={i} />
                    <span className="min-w-0 flex-1">
                      <span className="block font-bold [overflow-wrap:anywhere]">{s.full_name}</span>
                      <span className="block text-caption text-ink-muted">
                        {s.class_label ?? "No class"} · {s.admission_no}
                      </span>
                    </span>
                    {s.status !== "active" ? (
                      <Pill tone="gold">{statusLabel[s.status]}</Pill>
                    ) : (
                      <ChevronIcon className="h-5 w-5 text-[#98a2b3]" />
                    )}
                  </Link>
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </div>
  );
}

/** Reads the list filters from the address, keeping only real classes and statuses. */
export function readListQuery(query: Record<string, string | string[] | undefined>, classes: ClassRow[]): ListQuery {
  const one = (v: string | string[] | undefined) => (typeof v === "string" ? v : "");
  const statuses = ["active", "graduated", "withdrawn", "transferred", "all"];
  return {
    q: one(query.q).trim().slice(0, 80),
    classId: classes.some((c) => c.id === one(query.class)) ? one(query.class) : "",
    status: statuses.includes(one(query.status)) ? (one(query.status) as StudentStatus | "all") : "active",
  };
}
