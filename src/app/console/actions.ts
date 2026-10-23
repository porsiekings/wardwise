"use server";

import { updateTag } from "next/cache";
import { schoolTag } from "@/lib/schools";
import { createSessionClient } from "@/lib/supabase/server";
import {
  checkSchoolInput,
  explainDatabaseError,
  readSchoolForm,
  type FieldErrors,
} from "@/lib/school-input";

// Actions never redirect on the server: a server-side redirect skips the
// address routing in src/proxy.ts. They return "goTo" and the browser moves.
export type FormState = { error?: string; fields?: FieldErrors; goTo?: string };

export async function signIn(_prev: FormState, form: FormData): Promise<FormState> {
  const email = String(form.get("email") ?? "").trim();
  const password = String(form.get("password") ?? "");
  if (!email || !password) return { error: "Enter your email and password." };

  const supabase = await createSessionClient();
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) return { error: "That email or password is wrong. Try again." };

  // The database decides who the owner is, and logs the sign-in.
  const { error: logError } = await supabase.rpc("console_log_sign_in");
  if (logError) {
    await supabase.auth.signOut();
    return {
      error:
        logError.code === "42501"
          ? "This account is not the platform owner."
          : "Something went wrong. Please try again.",
    };
  }
  return { goTo: "/" };
}

export async function signOut(): Promise<FormState> {
  const supabase = await createSessionClient();
  await supabase.auth.signOut();
  return { goTo: "/sign-in" };
}

export async function addSchool(_prev: FormState, form: FormData): Promise<FormState> {
  const input = readSchoolForm(form);
  const fields = checkSchoolInput(input, { checkSubdomain: true });
  if (Object.keys(fields).length > 0) return { error: "Check the highlighted details.", fields };

  const supabase = await createSessionClient();
  const { data: id, error } = await supabase.rpc("console_add_school", {
    p_name: input.name,
    p_short_name: input.shortName,
    p_subdomain: input.subdomain,
    p_brand_color: input.brandColor,
    p_tint_color: input.tintColor,
    p_address: input.address,
  });
  if (error) return { error: explainDatabaseError(error) };
  updateTag(schoolTag(input.subdomain));
  return { goTo: `/schools/${id}?saved=added` };
}

export async function updateSchool(id: string, _prev: FormState, form: FormData): Promise<FormState> {
  const input = readSchoolForm(form);
  const fields = checkSchoolInput(input, { checkSubdomain: false });
  if (Object.keys(fields).length > 0) return { error: "Check the highlighted details.", fields };

  const supabase = await createSessionClient();
  const { data: subdomain, error } = await supabase.rpc("console_update_school", {
    p_id: id,
    p_name: input.name,
    p_short_name: input.shortName,
    p_brand_color: input.brandColor,
    p_tint_color: input.tintColor,
    p_address: input.address,
  });
  if (error) return { error: explainDatabaseError(error) };
  updateTag(schoolTag(subdomain));
  return { goTo: `/schools/${id}?saved=updated` };
}

export async function setSchoolStatus(id: string, status: "active" | "disabled"): Promise<FormState> {
  const supabase = await createSessionClient();
  const { data: subdomain, error } = await supabase.rpc("console_set_school_status", {
    p_id: id,
    p_status: status,
  });
  if (error?.code === "42501") return { goTo: "/sign-in" };
  if (error) return { error: explainDatabaseError(error) };
  updateTag(schoolTag(subdomain));
  return { goTo: `/schools/${id}?saved=${status === "disabled" ? "disabled" : "enabled"}` };
}
