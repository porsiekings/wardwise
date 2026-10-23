import { redirect } from "next/navigation";
import { createSessionClient } from "@/lib/supabase/server";

// Console pages run on console.<domain>, so paths here are the ones the
// browser sees ("/sign-in"), not the internal folder ("/console/sign-in").

/** A database connection acting as the signed-in owner, or a trip to the sign-in page. */
export async function ownerClient() {
  const supabase = await createSessionClient();
  const { data } = await supabase.auth.getClaims();
  if (!data?.claims) redirect("/sign-in");
  return supabase;
}

/** The database refuses anyone who is not the owner; send them to sign in. */
export function handleRefusal(error: { code?: string } | null) {
  if (error?.code === "42501") redirect("/sign-in");
}

export type ConsoleSchool = {
  id: string;
  name: string;
  short_name: string;
  subdomain: string;
  brand_color: string;
  tint_color: string;
  address: string | null;
  status: "active" | "disabled";
  created_at: string;
};

export const lagosTime = new Intl.DateTimeFormat("en-NG", {
  timeZone: "Africa/Lagos",
  dateStyle: "medium",
  timeStyle: "short",
});
