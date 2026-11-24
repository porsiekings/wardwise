import type { Metadata } from "next";
import { demoSchoolUrl, whatsappLink } from "./front/content";
import { FrontPage } from "./front/front-page";

export const metadata: Metadata = {
  title: "Wardwise: school management for Nigerian secondary schools",
  description:
    "From the school gate to the report card: the gate, attendance, students, parents, results and fees, in one system.",
};

// The owner's WhatsApp number and the demo school's address come from the settings
// (WARDWISE_WHATSAPP, WARDWISE_DEMO_URL), never from the code.
export default function Home() {
  return (
    <FrontPage
      whatsapp={whatsappLink(process.env.WARDWISE_WHATSAPP)}
      demoUrl={demoSchoolUrl(process.env.WARDWISE_DEMO_URL, process.env.ROOT_DOMAINS, process.env.SITE_ADDRESSES)}
    />
  );
}
