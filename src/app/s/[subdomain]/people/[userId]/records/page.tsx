import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { ActionButton } from "@/components/action-button";
import { EmptyState, IconTile, SectionTitle } from "@/components/app";
import { Sheet, Toast } from "@/components/app-client";
import { PlusIcon, ShieldIcon } from "@/components/icons";
import { Bone, Loading } from "@/components/skeleton";
import { cardClass, chipButtonClass, dangerButtonClass, primaryButtonClass } from "@/components/ui";
import { isFamilyRole, isPeopleManager, manageableRoles } from "@/lib/roles";
import { recordKindLabel } from "@/lib/teaching";
import { requireMember, schoolOrNotFound } from "../../../member";
import { SchoolShell } from "../../../school-shell";
import { deleteAllRecords, removeRecord } from "../../profile-actions";
import { OpenRecordButton, RecordForm } from "../../profile-forms";

// A staff member's certificates and qualifications (step 6). The proprietor and admins only.
// Opening this page is recorded in the audit log, and so is opening each document.
export default function RecordsPage(props: PageProps<"/s/[subdomain]/people/[userId]/records">) {
  return (
    <Suspense
      fallback={
        <Loading label="Loading their certificates">
          <div className="app-hero h-48" />
          <div className="mx-auto -mt-16 w-full max-w-3xl px-4 sm:px-6 lg:px-10">
            <Bone className="h-64 w-full rounded-[28px]" />
          </div>
        </Loading>
      }
    >
      <Records params={props.params} searchParams={props.searchParams} />
    </Suspense>
  );
}

const SAVED: Record<string, string> = {
  record: "Certificate saved.",
  record_removed: "Certificate removed, with its document.",
  records_deleted: "All their certificates and documents are deleted.",
};

type Record_ = { id: string; kind: string; title: string; institution: string | null; year: number | null; has_file: boolean };

async function Records({
  params,
  searchParams,
}: {
  params: Promise<{ subdomain: string; userId: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [{ subdomain, userId }, query] = await Promise.all([params, searchParams]);
  const school = await schoolOrNotFound(subdomain);
  const { supabase, me } = await requireMember(subdomain);
  if (!isPeopleManager(me.role)) redirect("/home");
  const { data: personRow } = await supabase.from("school_member").select("user_id, full_name, role, status").eq("user_id", userId).maybeSingle();
  const person = personRow as { user_id: string; full_name: string; role: string; status: string } | null;
  if (!person || isFamilyRole(person.role as never)) notFound();
  if (person.user_id !== me.user_id && !manageableRoles(me.role).includes(person.role as never)) redirect(`/people/${userId}`);

  // The logged door: this read is recorded as "viewed X's certificates".
  const { data, error } = await supabase.rpc("staff_records_for", { p_user: userId });
  if (error) redirect(`/people/${userId}`);
  const records = (data as Record_[] | null) ?? [];
  const left = person.status === "disabled";
  const saved = typeof query.saved === "string" ? SAVED[query.saved] : undefined;

  return (
    <SchoolShell
      school={school}
      me={me}
      current="people"
      title="Certificates"
      subtitle={`${person.full_name}. Private: only the proprietor and admins. Every look is in the audit log.`}
      back={{ href: `/people/${userId}`, label: "Back to their profile" }}
    >
      {saved && <Toast message={saved} />}

      {left && records.length > 0 && (
        <section className={`${cardClass} mb-4 border-2 border-danger-tint`}>
          <h2 className="text-heading font-bold">{person.full_name} has left</h2>
          <p className="mt-1 text-body text-ink-muted">
            Their account is switched off. Delete their certificates and documents now: the school shouldn&apos;t keep them longer than needed.
          </p>
          <div className="mt-4">
            <Sheet
              label="Delete their records"
              title="Delete all their certificates?"
              description="Every certificate and document of theirs is deleted for good. This can't be undone."
              triggerClass={dangerButtonClass}
            >
              <ActionButton action={deleteAllRecords.bind(null, userId)} label="Delete them all" pendingLabel="Deleting…" className={dangerButtonClass} />
            </Sheet>
          </div>
        </section>
      )}

      <SectionTitle
        action={
          !left ? (
            <Sheet label="Add" title="Add a certificate" triggerClass={chipButtonClass} icon={<PlusIcon className="h-4 w-4" />}>
              <RecordForm userId={userId} />
            </Sheet>
          ) : undefined
        }
      >
        {records.length ? `${records.length} on file` : "On file"}
      </SectionTitle>
      {records.length === 0 ? (
        <div className={cardClass}>
          <EmptyState
            title="None added yet"
            icon={<ShieldIcon />}
            action={
              !left ? (
                <Sheet label="Add a certificate" title="Add a certificate" triggerClass={primaryButtonClass}>
                  <RecordForm userId={userId} />
                </Sheet>
              ) : undefined
            }
          >
            Add their degree, teaching certificate (TRCN, NCE, PGDE) or other qualifications, with a photo or PDF of each.
          </EmptyState>
        </div>
      ) : (
        <ul className={`${cardClass} p-1.5`}>
          {records.map((r) => (
            <li key={r.id} className="flex gap-3.5 border-t border-line px-3 py-3 first:border-0">
              <IconTile tone="purple">
                <ShieldIcon />
              </IconTile>
              <div className="min-w-0 flex-1">
                <p className="font-bold leading-snug [overflow-wrap:anywhere]">{r.title}</p>
                <p className="mt-0.5 text-caption text-ink-muted">
                  {[recordKindLabel(r.kind), r.institution, r.year, r.has_file ? null : "no document"].filter(Boolean).join(" · ")}
                </p>
                <div className="mt-2 flex flex-wrap gap-2">
                  {r.has_file && <OpenRecordButton recordId={r.id} title={r.title} />}
                  <Sheet label="Remove" title={`Remove ${r.title}?`} description="The certificate and its document are deleted for good." triggerClass={chipButtonClass}>
                    <ActionButton action={removeRecord.bind(null, userId, r.id)} label="Remove it" pendingLabel="Removing…" className={dangerButtonClass} />
                  </Sheet>
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}
    </SchoolShell>
  );
}
