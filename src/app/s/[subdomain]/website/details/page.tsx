import Link from "next/link";
import { Suspense } from "react";
import { FormSkeleton, Loading } from "@/components/skeleton";
import { textButtonClass } from "@/components/ui";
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
          <div className="h-28 bg-line motion-safe:animate-pulse" />
          <div className="mx-auto mt-10 w-full max-w-2xl px-4 sm:px-6">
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
    <SchoolShell school={school} me={me} current="website">
      <Link href="/website" className={`${textButtonClass} -ml-2 self-start font-normal`}>
        Back to your website
      </Link>
      <h1 className="text-title font-bold">School details and logo</h1>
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
    </SchoolShell>
  );
}
