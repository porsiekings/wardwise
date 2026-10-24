import { cacheLife, cacheTag } from "next/cache";
import { createPublicClient } from "@/lib/supabase/server";

export type PublicSchool = {
  id: string;
  name: string;
  short_name: string;
  subdomain: string;
  brand_color: string;
  tint_color: string;
  logo_path: string | null;
};

/** Cache label for one school's public details. Console changes refresh it at once. */
export const schoolTag = (subdomain: string) => `school:${subdomain}`;

/**
 * A school's public details (name and colours only), kept ready so school pages
 * open fast. Owner console changes refresh this straight away (see console/actions.ts);
 * anything else is picked up within a minute.
 */
export async function getPublicSchool(subdomain: string): Promise<PublicSchool | null> {
  "use cache";
  cacheTag(schoolTag(subdomain));
  cacheLife("minutes");
  const { data, error } = await createPublicClient().rpc("school_public", { p_subdomain: subdomain });
  if (error) throw new Error("School details could not be loaded.");
  return (data as PublicSchool[] | null)?.[0] ?? null;
}
