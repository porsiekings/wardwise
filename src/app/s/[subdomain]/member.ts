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
  /** Two-step verification (Stage 10): "not_needed", "setup", "verify" or "done". */
  two_step: "not_needed" | "setup" | "verify" | "done";
  /** Their own staff photo in private storage (Stage 10c-3), or null. */
  photo_path: string | null;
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
export async function requireMember(subdomain: string, opts: { passwordPage?: boolean; twoStepPage?: boolean } = {}) {
  const { supabase, me } = await currentMember(subdomain);
  if (!me) redirect("/sign-in");
  // Proprietors and school admins pass two-step first; until then the database gives them
  // nothing of the school's anyway.
  if ((me.two_step === "setup" || me.two_step === "verify") && !opts.twoStepPage) {
    redirect(opts.passwordPage ? "/two-step?next=password" : "/two-step");
  }
  if (me.must_change_password && !opts.passwordPage && !opts.twoStepPage) redirect("/change-password");
  return { supabase, me };
}
