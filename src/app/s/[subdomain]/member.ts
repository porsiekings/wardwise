import "server-only";
import { notFound, redirect } from "next/navigation";
import type { Role } from "@/lib/roles";
import { getPublicSchool } from "@/lib/schools";
import { createSessionClient } from "@/lib/supabase/server";

// Paths here are the ones the browser sees on the school's address ("/sign-in"),
// not the internal folder ("/s/samdeb/sign-in").

export type Me = {
  user_id: string;
  full_name: string;
  role: Role;
  must_change_password: boolean;
  school_name: string;
  school_short_name: string;
};

export async function schoolOrNotFound(subdomain: string) {
  const school = await getPublicSchool(subdomain);
  if (!school) notFound();
  return school;
}

/** The signed-in person, if they are an active member of THIS school. */
export async function currentMember(subdomain: string) {
  const supabase = await createSessionClient();
  const { data: claims } = await supabase.auth.getClaims();
  if (!claims?.claims) return { supabase, me: null };
  const { data } = await supabase.rpc("member_me", { p_subdomain: subdomain });
  return { supabase, me: (data as Me[] | null)?.[0] ?? null };
}

/**
 * Pages for signed-in people: anyone else goes to sign in. The database checks the
 * person's school from their membership, never from anything the browser sends.
 */
export async function requireMember(subdomain: string, opts: { passwordPage?: boolean } = {}) {
  const { supabase, me } = await currentMember(subdomain);
  if (!me) redirect("/sign-in");
  if (me.must_change_password && !opts.passwordPage) redirect("/change-password");
  return { supabase, me };
}
