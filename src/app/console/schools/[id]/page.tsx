import Link from "next/link";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Bone, FormSkeleton, Loading } from "@/components/skeleton";
import { cardClass, fadeInClass, secondaryButtonClass, textButtonClass } from "@/components/ui";
import { ActionButton } from "@/components/action-button";
import { addressFor, siteAddresses } from "@/lib/hosts";
import { setSchoolStatus, updateSchool } from "../../actions";
import { handleRefusal, ownerClient, type ConsoleSchool } from "../../owner";
import { SchoolForm } from "../../school-form";
import { ProprietorSection } from "./proprietor";
import { UsageSection } from "./usage";

const savedMessages: Record<string, string> = {
  added: "School added.",
  updated: "Changes saved.",
  two_step: "The proprietor's two-step sign-in is reset. They'll set it up again at their next sign-in.",
  disabled: "School disabled. Its pages are now hidden.",
  enabled: "School enabled. Its pages are visible again.",
};

export default function EditSchoolPage(props: PageProps<"/console/schools/[id]">) {
  return (
    <>
      <Link href="/" className={`${textButtonClass} -ml-2 self-start font-normal`}>
        Back to schools
      </Link>
      <Suspense
        fallback={
          <Loading label="Loading the school">
            <Bone className="h-7 w-56" />
            <Bone className="mt-4 h-6 w-72 max-w-full" />
            <FormSkeleton fields={6} />
          </Loading>
        }
      >
        <EditSchool params={props.params} searchParams={props.searchParams} />
      </Suspense>
    </>
  );
}

async function EditSchool({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [{ id }, query] = await Promise.all([params, searchParams]);
  const supabase = await ownerClient();
  const { data, error } = await supabase.rpc("console_list_schools");
  handleRefusal(error);
  const school = (data as ConsoleSchool[] | null)?.find((s) => s.id === id);
  if (!school) notFound();

  const saved = typeof query.saved === "string" ? savedMessages[query.saved] : undefined;
  const pageUrl = await schoolPageUrl(school.subdomain);
  const disabled = school.status === "disabled";

  return (
    <div className={fadeInClass}>
      <h1 className="text-title font-bold">{school.name}</h1>
      {saved && (
        <p role="status" className="mt-4 rounded-[6px] bg-success-tint px-4 py-3 text-body text-success-ink">
          {saved}
        </p>
      )}
      <p className="mt-4 text-body">
        School page:
        <br />
        {disabled ? (
          <span className="text-ink-muted [overflow-wrap:anywhere]">{pageUrl} (hidden while disabled)</span>
        ) : (
          <a href={pageUrl} className="font-bold underline underline-offset-4 [overflow-wrap:anywhere]">
            {pageUrl}
          </a>
        )}
      </p>

      <SchoolForm
        action={updateSchool.bind(null, school.id)}
        editing
        submitLabel="Save changes"
        initial={{
          name: school.name,
          short_name: school.short_name,
          subdomain: school.subdomain,
          brand_color: school.brand_color,
          tint_color: school.tint_color,
          address: school.address ?? "",
        }}
      />

      <Suspense fallback={<Bone className="mt-8 h-40 w-full rounded-[12px]" />}>
        <UsageSection schoolId={school.id} />
      </Suspense>

      <Suspense fallback={<Bone className="mt-8 h-64 w-full rounded-[12px]" />}>
        <ProprietorSection schoolId={school.id} schoolName={school.name} />
      </Suspense>

      <section className={`${cardClass} mt-8`}>
        <h2 className="text-heading font-bold">{disabled ? "Enable school" : "Disable school"}</h2>
        <p className="mt-2 text-body text-ink-muted">
          {disabled
            ? "Enabling makes the school's pages visible again."
            : "Disabling hides the school's pages. Nothing is deleted, and you can enable it again."}
        </p>
        <div className="mt-4">
          <ActionButton
            action={setSchoolStatus.bind(null, school.id, disabled ? "active" : "disabled")}
            label={disabled ? "Enable school" : "Disable school"}
            pendingLabel="Saving…"
            className={secondaryButtonClass}
          />
        </div>
      </section>
    </div>
  );
}

/** The school's own address from SITE_ADDRESSES, or console.localhost:3000 becomes samdeb.localhost:3000. */
async function schoolPageUrl(subdomain: string) {
  const named = addressFor(subdomain, siteAddresses(process.env.SITE_ADDRESSES));
  if (named) return `https://${named}`;
  const host = (await headers()).get("host") ?? "";
  const proto = host.startsWith("localhost") || host.includes(".localhost") ? "http" : "https";
  return `${proto}://${host.replace(/^console\./, `${subdomain}.`)}`;
}
