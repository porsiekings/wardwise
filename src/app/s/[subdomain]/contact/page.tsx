import type { Metadata } from "next";
import { formatPhone } from "@/lib/login-id";
import { getSite } from "@/lib/website";
import { InnerPage } from "../site/inner-page";
import { PageHead } from "../site/site-shell";

export async function generateMetadata(props: PageProps<"/s/[subdomain]/contact">): Promise<Metadata> {
  const site = await getSite((await props.params).subdomain);
  return { title: site ? `Contact ${site.school.name}` : "School not found" };
}

// No contact form in this stage: visitors call, WhatsApp, email or visit, so no visitor data is collected.
export default function ContactPage(props: PageProps<"/s/[subdomain]/contact">) {
  return (
    <InnerPage
      params={props.params}
      section="contact"
      render={(site) => {
        const s = site.settings;
        const ways = [
          s.phone && { label: "Call", value: formatPhone(s.phone), href: `tel:${s.phone}` },
          s.whatsapp && { label: "WhatsApp", value: formatPhone(s.whatsapp), href: `https://wa.me/${s.whatsapp.replace(/^\+/, "")}` },
          s.email && { label: "Email", value: s.email, href: `mailto:${s.email}` },
          s.facebook_url && { label: "Facebook", value: "Follow us", href: s.facebook_url },
          s.instagram_url && { label: "Instagram", value: "Follow us", href: s.instagram_url },
        ].filter(Boolean) as { label: string; value: string; href: string }[];
        return (
          <>
            <PageHead title={`Contact ${site.school.short_name}`} intro="Call, WhatsApp, email or come and see us." />
            <section className="wrap visit" aria-label="Contact details">
              <div>
                <h2>Come and see us</h2>
                {s.address ? (
                  <p className="intro whitespace-pre-line">{s.address}</p>
                ) : (
                  <p className="intro">Ask the school office for directions.</p>
                )}
                {s.office_hours && <p className="intro">Office hours: {s.office_hours}</p>}
              </div>
              <ul>
                {ways.length === 0 && (
                  <li>
                    <span>Contact details are coming soon.</span>
                  </li>
                )}
                {ways.map((w) => (
                  <li key={w.label}>
                    <a href={w.href} {...(w.href.startsWith("https") ? { target: "_blank", rel: "noopener noreferrer" } : {})}>
                      {w.label} <small>{w.value}</small>
                    </a>
                  </li>
                ))}
              </ul>
            </section>
          </>
        );
      }}
    />
  );
}
