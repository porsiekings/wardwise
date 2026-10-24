import "server-only";
import { redirect } from "next/navigation";
import { isPeopleManager } from "@/lib/roles";
import { photoUrl } from "@/lib/website";
import { requireMember, schoolOrNotFound } from "../member";

/**
 * Website editor pages: the proprietor and school admins only. Everyone else goes home.
 * Returns the person's own school id, read from their membership on the server.
 * Website content is public, so visitors' access rules let anyone READ every school's
 * published items: editor queries must always filter by this school id.
 */
export async function requireWebsiteEditor(subdomain: string) {
  const school = await schoolOrNotFound(subdomain);
  const { supabase, me } = await requireMember(subdomain);
  if (!isPeopleManager(me.role)) redirect("/home");
  const { data: schoolId } = await supabase.rpc("my_school_id");
  if (!schoolId) redirect("/sign-in");
  return { supabase, me, school, schoolId: schoolId as string };
}

/** Where uploaded photos are served from (photo paths are added after it). */
export const photoBase = () => photoUrl("").replace(/\/$/, "");
