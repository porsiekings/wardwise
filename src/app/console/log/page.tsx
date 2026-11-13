import Link from "next/link";
import { Suspense } from "react";
import { CardListSkeleton, Loading } from "@/components/skeleton";
import { cardClass, fadeInClass, textButtonClass } from "@/components/ui";
import { handleRefusal, lagosTime, ownerClient } from "../owner";

type LogRow = {
  at: string;
  actor_email: string | null;
  action: string;
  school_name: string | null;
};

const actionNames: Record<string, string> = {
  console_sign_in: "Signed in to the console",
  school_added: "Added a school",
  viewed_usage: "Looked at a school's usage",
  two_step_reset: "Reset a proprietor's two-step sign-in",
  school_updated: "Changed a school's details",
  school_disabled: "Disabled a school",
  school_enabled: "Enabled a school",
  proprietor_set: "Set a school's proprietor",
};

export default function LogPage() {
  return (
    <>
      <Link href="/" className={`${textButtonClass} -ml-2 self-start font-normal`}>
        Back to schools
      </Link>
      <h1 className="text-title font-bold">Console log</h1>
      <p className="mt-2 text-body text-ink-muted">
        Every use of the console, newest first. Entries can never be changed or deleted.
      </p>
      <Suspense
        fallback={
          <Loading label="Loading the console log">
            <CardListSkeleton count={5} cardHeight="h-20" />
          </Loading>
        }
      >
        <LogList />
      </Suspense>
    </>
  );
}

async function LogList() {
  const supabase = await ownerClient();
  const { data, error } = await supabase.rpc("console_audit_log", { p_limit: 200 });
  handleRefusal(error);
  const rows = (data as LogRow[] | null) ?? [];
  if (error) {
    return (
      <p role="alert" className="mt-6 rounded-[6px] bg-danger-tint px-4 py-3 text-body text-danger-ink">
        The console log could not be loaded. Check your internet connection and refresh the page.
      </p>
    );
  }
  if (rows.length === 0) {
    return <p className="mt-6 rounded-[12px] bg-surface p-6 text-body">Nothing has been logged yet.</p>;
  }

  return (
    <ul className={`mt-6 space-y-3 ${fadeInClass}`}>
      {rows.map((r, i) => (
        <li key={i} className={cardClass}>
          <p className="text-body font-bold">
            {actionNames[r.action] ?? r.action}
            {r.school_name && `: ${r.school_name}`}
          </p>
          <p className="mt-1 break-all text-caption text-ink-muted">
            {lagosTime.format(new Date(r.at))} · {r.actor_email ?? "unknown"}
          </p>
        </li>
      ))}
    </ul>
  );
}
