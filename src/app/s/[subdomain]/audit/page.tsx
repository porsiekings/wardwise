import { statusLabel, type StudentStatus } from "@/lib/students";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { Bone, CardListSkeleton, Loading } from "@/components/skeleton";
import { cardClass } from "@/components/ui";
import { roleLabel, type Role } from "@/lib/roles";
import { lagosTime } from "@/lib/time";
import { requireMember, schoolOrNotFound } from "../member";
import { SchoolShell } from "../school-shell";

type Entry = {
  id: number;
  at: string;
  actor_name: string | null;
  by_platform_owner: boolean;
  action: string;
  target_name: string | null;
  details: {
    role?: Role;
    from?: string;
    to?: string;
    page?: string;
    title?: string;
    caption?: string;
    guardian?: string;
    relationship?: string;
    file?: string;
    students?: number;
    new_guardians?: number;
    count?: number;
    reason?: string;
  };
};

/** Each log entry as a plain-English sentence. */
function describe(e: Entry): string {
  const who = e.actor_name ?? "Someone";
  const them = e.target_name ?? "an account";
  switch (e.action) {
    case "signed_in":
      return `${who} signed in`;
    case "password_changed":
      return `${who} chose a new password`;
    case "account_added":
      return `${who} added ${them}${e.details.role ? ` as ${roleLabel[e.details.role]}` : ""}`;
    case "role_changed":
      return `${who} changed ${them}'s role${e.details.from && e.details.to ? ` from ${roleLabel[e.details.from as Role]} to ${roleLabel[e.details.to as Role]}` : ""}`;
    case "account_disabled":
      return `${who} switched off ${them}'s account`;
    case "account_enabled":
      return `${who} switched ${them}'s account back on`;
    case "temporary_password_set":
      return `${who} made a temporary password for ${them}`;
    case "proprietor_set":
      return `${who} made ${them} the proprietor`;
    case "proprietor_replaced":
      return `${who} replaced ${them} as proprietor`;
    case "owner_viewed_proprietor":
      return `${who} looked at the proprietor's details`;
    case "website_details_updated":
      return `${who} changed the website's details or homepage`;
    case "website_page_updated":
      return `${who} changed the ${e.details.page === "admissions" ? "Admissions" : "About"} page`;
    case "news_created":
      return `${who} started a news post: ${e.details.title ?? ""}`;
    case "news_updated":
      return `${who} edited a news post: ${e.details.title ?? ""}`;
    case "news_published":
      return `${who} published news: ${e.details.title ?? ""}`;
    case "news_unpublished":
      return `${who} unpublished news: ${e.details.title ?? ""}`;
    case "news_deleted":
      return `${who} deleted a news post: ${e.details.title ?? ""}`;
    case "gallery_photo_added":
      return `${who} added a gallery photo: ${e.details.caption ?? ""}`;
    case "gallery_photo_removed":
      return `${who} removed a gallery photo: ${e.details.caption ?? ""}`;
    case "logo_updated":
      return `${who} changed the school logo`;
    case "logo_removed":
      return `${who} removed the school logo`;
    case "photo_uploaded":
      return `${who} uploaded a photo, confirming permission to publish it`;
    // Stage 4: students, parents and classes.
    case "student_viewed":
      return `${who} viewed ${them}'s record`;
    case "guardian_viewed":
      return `${who} viewed the record of ${them} (parent)`;
    case "student_added":
      return `${who} added the student ${them}`;
    case "student_updated":
      return `${who} edited ${them}'s details`;
    case "student_status_changed":
      return `${who} changed ${them}'s status${e.details.to ? ` to ${statusLabel[e.details.to as StudentStatus] ?? e.details.to}` : ""}`;
    case "student_photo_changed":
      return `${who} changed ${them}'s photo`;
    case "guardian_added":
      return `${who} added the parent ${them}`;
    case "guardian_updated":
      return `${who} edited the details of ${them} (parent)`;
    case "guardian_consent_recorded":
      return `${who} recorded consent from ${them} (parent)`;
    case "guardian_linked":
      return `${who} linked ${e.details.guardian ?? "a parent"} to ${them}${e.details.relationship ? ` as ${e.details.relationship}` : ""}`;
    case "guardian_unlinked":
      return `${who} removed ${e.details.guardian ?? "a parent"} from ${them}`;
    case "guardian_link_updated":
      return `${who} changed ${them}'s main contact`;
    case "students_imported":
      return `${who} imported ${e.details.students ?? 0} students and ${e.details.new_guardians ?? 0} new parents from ${e.details.file ?? "a spreadsheet"}`;
    case "class_added":
      return `${who} added the class ${them}`;
    case "class_updated":
      return `${who} changed the class ${them}`;
    case "class_removed":
      return `${who} removed the class ${them}`;
    case "school_year_added":
      return `${who} set up the school year ${them}`;
    case "school_year_updated":
      return `${who} changed the school year ${them}`;
    // Stage 5: ID cards.
    case "cards_issued":
      return `${who} made ${e.details.count ?? 0} ID cards`;
    case "card_issued":
      return `${who} made an ID card for ${them}`;
    case "card_reissued":
      return `${who} blocked ${them}'s ID card${e.details.reason ? ` (${e.details.reason})` : ""} and made a new one`;
    case "cards_printed":
      return `${who} printed ${e.details.count === 1 ? "1 ID card" : `${e.details.count ?? 0} ID cards`} for ${them}`;
    default:
      return `${who}: ${e.action.replaceAll("_", " ")}`;
  }
}

export default function AuditPage(props: PageProps<"/s/[subdomain]/audit">) {
  return (
    <Suspense
      fallback={
        <Loading label="Loading the audit log">
          <div className="h-28 bg-line motion-safe:animate-pulse" />
          <div className="mx-auto mt-10 w-full max-w-2xl px-4 sm:px-6">
            <Bone className="h-7 w-40" />
            <CardListSkeleton count={5} cardHeight="h-20" />
          </div>
        </Loading>
      }
    >
      <Audit params={props.params} />
    </Suspense>
  );
}

async function Audit({ params }: { params: Promise<{ subdomain: string }> }) {
  const { subdomain } = await params;
  const school = await schoolOrNotFound(subdomain);
  const { supabase, me } = await requireMember(subdomain);
  if (me.role !== "proprietor" && me.role !== "school_admin") redirect("/home");

  // The access rules only return this school's entries, and only to its proprietor and admins.
  const { data, error } = await supabase
    .from("audit_log")
    .select("id, at, actor_name, by_platform_owner, action, target_name, details")
    .order("at", { ascending: false })
    .order("id", { ascending: false })
    .limit(200);
  const entries = (data as Entry[] | null) ?? [];

  return (
    <SchoolShell school={school} me={me} current="audit">
      <h1 className="text-title font-bold">Audit log</h1>
      <p className="mt-2 text-body text-ink-muted">
        Who did what at {school.short_name}, newest first. Nobody can change or delete these entries. Anything
        the Wardwise platform owner does here is marked.
      </p>
      {error ? (
        <p role="alert" className="mt-6 rounded-[6px] bg-danger-tint px-4 py-3 text-body text-danger-ink">
          The audit log could not be loaded. Check your internet connection and refresh the page.
        </p>
      ) : entries.length === 0 ? (
        <p className="mt-6 rounded-[12px] bg-surface p-6 text-body">Nothing has been recorded yet.</p>
      ) : (
        <ul className="mt-6 space-y-3">
          {entries.map((e) => (
            <li key={e.id} className={cardClass}>
              <p className="text-body font-bold">{describe(e)}</p>
              <p className="mt-1 text-caption text-ink-muted">
                {lagosTime.format(new Date(e.at))}
                {e.by_platform_owner && " · by the Wardwise platform owner"}
              </p>
            </li>
          ))}
        </ul>
      )}
    </SchoolShell>
  );
}
