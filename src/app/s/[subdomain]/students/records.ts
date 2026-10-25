import "server-only";
import { redirect } from "next/navigation";
import { isPeopleManager } from "@/lib/roles";
import type { ClassRow, SchoolYear } from "@/lib/students";
import { requireMember, schoolOrNotFound } from "../member";

/**
 * Student and parent records, classes and imports: the proprietor and school admins only.
 * Everyone else goes home. The database's access rules check this again on every query.
 */
export async function requireRecordsManager(subdomain: string) {
  const school = await schoolOrNotFound(subdomain);
  const { supabase, me } = await requireMember(subdomain);
  if (!isPeopleManager(me.role)) redirect("/home");
  return { supabase, me, school };
}

type Client = Awaited<ReturnType<typeof requireRecordsManager>>["supabase"];

/** The current school year and its classes, in level and arm order. */
export async function currentClasses(supabase: Client) {
  const { data: year } = await supabase
    .from("academic_year")
    .select("id, name, starts_on, ends_on")
    .eq("is_current", true)
    .maybeSingle();
  if (!year) return { year: null, classes: [] as ClassRow[] };
  const { data } = await supabase
    .from("class")
    .select("id, level, arm, class_teacher_id, academic_year_id")
    .eq("academic_year_id", year.id)
    .order("level")
    .order("arm");
  return { year: year as SchoolYear, classes: (data as ClassRow[] | null) ?? [] };
}
