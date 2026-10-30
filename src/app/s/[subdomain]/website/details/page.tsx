import { Suspense } from "react";
import { FormSkeleton, Loading } from "@/components/skeleton";
import { cardClass } from "@/components/ui";
import { formatPhone } from "@/lib/login-id";
import { getSite } from "@/lib/website";
import { SchoolShell } from "../../school-shell";
import { photoBase, requireWebsiteEditor } from "../editor";
import { DetailsForm, LogoEditor } from "./details-form";

export default function DetailsPage(props: PageProps<"/s/[subdomain]/website/details">) {
  return (
    <Suspense
      fallback={
        <Loading label="Loading the form">
          <div className="app-hero h-48" />
          <div className="mx-auto -mt-16 w-full max-w-3xl px-4 sm:px-6 lg:px-10">
            <FormSkeleton fields={8} />
          </div>
        </Loading>
      }
    >
      <Details params={props.params} />
    </Suspense>
  );
}

async function Details({ params }: { params: Promise<{ subdomain: string }> }) {
  const { subdomain } = await params;
  const { me, school } = await requireWebsiteEditor(subdomain);
  const site = await getSite(subdomain);
  const s = site!.settings;
  return (
    <SchoolShell school={school} me={me} current="website" title="School details and logo" back={{ href: "/website", label: "Back to your website" }}>
      <div className={cardClass}>
      <LogoEditor subdomain={subdomain} current={school.logo_path} publicBase={photoBase()} />
      <DetailsForm
        subdomain={subdomain}
        initial={{
          motto: s.motto ?? "",
          welcome: s.welcome ?? "",
          address: s.address ?? "",
          office_hours: s.office_hours ?? "",
          phone: s.phone ? formatPhone(s.phone) : "",
          whatsapp: s.whatsapp ? formatPhone(s.whatsapp) : "",
          email: s.email ?? "",
          facebook_url: s.facebook_url ?? "",
          instagram_url: s.instagram_url ?? "",
        }}
      />
      </div>
    </SchoolShell>
  );
}
