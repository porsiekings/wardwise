"use server";

import { updateTag } from "next/cache";
import { parseLoginId } from "@/lib/login-id";
import { schoolTag } from "@/lib/schools";
import { createSignInAccount, removeUnusedAccount, setSignInBlocked } from "@/lib/supabase/admin";
import { createSessionClient } from "@/lib/supabase/server";
import {
  checkSchoolInput,
  explainDatabaseError,
  readSchoolForm,
  type FieldErrors,
} from "@/lib/school-input";

// Actions never redirect on the server: a server-side redirect skips the
// address routing in src/proxy.ts. They return "goTo" and the browser moves.
export type FormState = {
  error?: string;
  fields?: FieldErrors;
  goTo?: string;
  temporaryPassword?: string;
  loginFieldError?: string;
};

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

// Stage 10: a proprietor who lost their phone and their backup codes. Removes their
// authenticator so they set up two-step again; logged in both logs.
export async function resetProprietorTwoStep(schoolId: string): Promise<FormState> {
  const supabase = await createSessionClient();
  const { error } = await supabase.rpc("console_reset_two_step", { p_school_id: schoolId });
  if (error?.code === "42501") return { goTo: "/sign-in" };
  if (error) return { error: explainDatabaseError(error) };
  return { goTo: `/schools/${schoolId}?saved=two_step` };
}

// Sets (or replaces) a school's proprietor. The database checks the owner again,
// switches off the previous proprietor and logs it in both the console log and the
// school's own audit log.
export async function setProprietor(schoolId: string, _prev: FormState, form: FormData): Promise<FormState> {
  const fullName = String(form.get("full_name") ?? "").trim();
  const login = parseLoginId(String(form.get("login") ?? ""));
  if (fullName.length < 2 || fullName.length > 120) return { error: "Enter the proprietor's full name." };
  if (!login) {
    return { loginFieldError: "Enter an email address or a Nigerian phone number, for example 0803 123 4567." };
  }

  const supabase = await createSessionClient();
  const { error: notOwner } = await supabase.rpc("console_list_schools");
  if (notOwner) return { goTo: "/sign-in" };

  const contact = login.kind === "email" ? { email: login.email } : { phone: login.phone };
  const account = await createSignInAccount(contact);
  if ("error" in account) {
    return account.error === "taken"
      ? { loginFieldError: "This email or phone number already has a Wardwise account." }
      : { error: "The account could not be created. Please try again." };
  }

  const { data: replaced, error } = await supabase.rpc("console_set_proprietor", {
    p_school_id: schoolId,
    p_user_id: account.userId,
    p_full_name: fullName,
    p_email: "email" in contact ? contact.email : null,
    p_phone: "phone" in contact ? contact.phone : null,
  });
  if (error) {
    await removeUnusedAccount(account.userId);
    return { error: explainDatabaseError(error) };
  }
  if (replaced) await setSignInBlocked(replaced as string, true);
  return { temporaryPassword: account.temporaryPassword };
}
