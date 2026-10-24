import Link from "next/link";
import { Suspense } from "react";
import { CardListSkeleton, Loading, Bone } from "@/components/skeleton";
import {
  cardLinkClass,
  fadeInClass,
  primaryButtonClass,
  secondaryButtonClass,
  textButtonClass,
} from "@/components/ui";
import { ActionButton } from "@/components/action-button";
import { signOut } from "./actions";
import { handleRefusal, ownerClient, type ConsoleSchool } from "./owner";

export default function SchoolsPage() {
  return (
    <>
      <div className="flex items-center justify-between gap-4">
        <h1 className="text-title font-bold">Schools</h1>
        <ActionButton
          action={signOut}
          label="Sign out"
          pendingLabel="Signing out…"
          className={textButtonClass}
        />
      </div>
      <Suspense
        fallback={
          <Loading label="Loading schools">
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <Bone className="h-12" />
              <Bone className="h-12" />
            </div>
            <CardListSkeleton count={3} cardHeight="h-[76px]" />
          </Loading>
        }
      >
        <SchoolList />
      </Suspense>
    </>
  );
}

async function SchoolList() {
  const supabase = await ownerClient();
  const { data, error } = await supabase.rpc("console_list_schools");
  handleRefusal(error);
  if (error) {
    return (
      <p role="alert" className="mt-4 rounded-[6px] bg-danger-tint px-4 py-3 text-body text-danger-ink">
        Schools could not be loaded. Check your internet connection and refresh the page.
      </p>
    );
  }
  const schools = data as ConsoleSchool[];

  return (
    <div className={fadeInClass}>
      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        <Link href="/schools/new" className={primaryButtonClass}>
          Add a school
        </Link>
        <Link href="/log" className={secondaryButtonClass}>
          Console log
        </Link>
      </div>
      {schools.length === 0 ? (
        <p className="mt-6 rounded-[12px] bg-surface p-6 text-body">
          No schools yet. Choose <strong>Add a school</strong> to set up the first one.
        </p>
      ) : (
        <ul className="mt-6 space-y-3">
          {schools.map((s) => (
            <li key={s.id}>
              <Link href={`/schools/${s.id}`} className={`${cardLinkClass} flex items-center gap-3`}>
                <span
                  aria-hidden
                  className="h-10 w-10 shrink-0 rounded-[6px]"
                  style={{ backgroundColor: s.brand_color }}
                />
                <span className="min-w-0 flex-1">
                  <span className="block text-body font-bold">{s.name}</span>
                  <span className="block break-all text-caption text-ink-muted">{s.subdomain}</span>
                </span>
                {s.status === "disabled" && (
                  <span className="rounded-[6px] bg-danger-tint px-2 text-caption font-bold text-danger-ink">
                    Disabled
                  </span>
                )}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
