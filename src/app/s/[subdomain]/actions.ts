"use server";

import { headers } from "next/headers";
import { parseLoginId } from "@/lib/login-id";
import { checkPassword } from "@/lib/passwords";
import { ROLES, type Role } from "@/lib/roles";
import { after } from "next/server";
import { sendDueMessages } from "@/lib/messaging/send";
import {
  createSignInAccount,
  practiceCode,
  removeUnusedAccount,
  requestPhoneCode,
  setNewPassword,
  setSignInBlocked,
  setTemporaryPassword,
  verifyPhoneCode,
} from "@/lib/supabase/admin";
import { createSessionClient } from "@/lib/supabase/server";

// Actions never redirect on the server (that would skip the address routing);
// they return "goTo" and the browser moves. The database decides who may do what.
export type FormState = {
  error?: string;
  fields?: Record<string, string>;
  goTo?: string;
  notice?: string;
  temporaryPassword?: string;
  personId?: string;
  /** Password reset by SMS: the phone a code was sent to, and (practice only) the code. */
  codeFor?: string;
  practiceCode?: string;
};

// Same message for a wrong password and for an account at another school, so nobody
// can find out which school an email address or phone number belongs to.
const WRONG_DETAILS = "That email, phone number or password is wrong. Try again.";

/** Plain-English message for a refusal from the database (its own messages are already plain). */
function explain(error: { code?: string; message?: string }) {
  if (error.code === "42501" || error.code === "P0002") return error.message ?? "You can't do this.";
  return "Something went wrong and nothing was saved. Please try again.";
}

// ---------- Signing in and out ----------

export async function signIn(subdomain: string, _prev: FormState, form: FormData): Promise<FormState> {
  const id = parseLoginId(String(form.get("login") ?? ""));
  const password = String(form.get("password") ?? "");
  if (!id || !password) return { error: "Enter your email or phone number, and your password." };

  const supabase = await createSessionClient();
  const { error } = await supabase.auth.signInWithPassword({
    email: id.kind === "email" ? id.email : id.signInEmail,
    password,
  });
  if (error) {
    return {
      error: error.code === "user_banned" ? "This account has been switched off. Ask your school admin." : WRONG_DETAILS,
    };
  }

  // The account must belong to THIS school's address.
  const { data: me } = await supabase.rpc("member_me", { p_subdomain: subdomain });
  if (!me?.length) {
    await supabase.auth.signOut();
    return { error: WRONG_DETAILS };
  }
  const { data } = await supabase.rpc("member_signed_in");
  const mustChange = (data as { must_change_password: boolean }[] | null)?.[0]?.must_change_password;
  // Proprietors and school admins: the authenticator code next (Stage 10).
  const twoStep = (me as { two_step: string }[])[0].two_step;
  if (twoStep === "setup" || twoStep === "verify") return { goTo: "/two-step" };
  return { goTo: mustChange ? "/change-password" : "/home" };
}

export async function signOut(): Promise<FormState> {
  const supabase = await createSessionClient();
  await supabase.auth.signOut();
  return { goTo: "/sign-in" };
}

// ---------- Passwords ----------

export async function forgotPassword(subdomain: string, _prev: FormState, form: FormData): Promise<FormState> {
  const id = parseLoginId(String(form.get("login") ?? ""));
  if (!id) return { fields: { login: "Enter the email address or phone number you sign in with." } };

  if (id.kind === "phone") {
    // A 6-digit code by SMS (practice sender only in this stage). The same answer whether or
    // not the number has an account here.
    await requestPhoneCode(subdomain, id.phone);
    after(() => sendDueMessages());
    return { codeFor: id.phone, practiceCode: (await practiceCode(id.phone)) ?? undefined };
  }

  const h = await headers();
  const host = h.get("host") ?? "";
  const proto = h.get("x-forwarded-proto") ?? (host.includes("localhost") ? "http" : "https");
  const supabase = await createSessionClient();
  await supabase.auth.resetPasswordForEmail(id.email, { redirectTo: `${proto}://${host}/auth/confirm` });
  // The same answer whether or not the address has an account here.
  return {
    notice: `If ${id.email} has an account at this school, we've sent it a link to choose a new password. It can take a minute to arrive.`,
  };
}

export async function resetWithCode(subdomain: string, phone: string, _prev: FormState, form: FormData): Promise<FormState> {
  const code = String(form.get("code") ?? "").replace(/\s/g, "");
  const password = String(form.get("password") ?? "");
  const confirm = String(form.get("confirm") ?? "");
  if (!/^\d{6}$/.test(code)) return { codeFor: phone, fields: { code: "Enter the 6-digit code from the text message." } };
  const problem = checkPassword(password);
  if (problem) return { codeFor: phone, fields: { password: problem } };
  if (password !== confirm) return { codeFor: phone, fields: { confirm: "The two passwords don't match." } };

  const userId = await verifyPhoneCode(subdomain, phone, code);
  if (!userId) {
    return { codeFor: phone, fields: { code: "That code is wrong or has expired. Check it, or ask for a new one." } };
  }
  const error = await setNewPassword(userId, password);
  if (error) {
    return {
      codeFor: phone,
      fields: { password: error.code === "weak_password" ? "Use at least 10 characters, with letters and numbers." : "That password can't be used. Try another." },
    };
  }
  return { goTo: "/sign-in?reset=done" };
}

export async function changePassword(subdomain: string, _prev: FormState, form: FormData): Promise<FormState> {
  const password = String(form.get("password") ?? "");
  const confirm = String(form.get("confirm") ?? "");
  const problem = checkPassword(password);
  if (problem) return { fields: { password: problem } };
  if (password !== confirm) return { fields: { confirm: "The two passwords don't match." } };

  const supabase = await createSessionClient();
  const { data: me } = await supabase.rpc("member_me", { p_subdomain: subdomain });
  if (!me?.length) return { goTo: "/sign-in" };

  const { error } = await supabase.auth.updateUser({ password });
  if (error) {
    if (error.code === "same_password") return { fields: { password: "Choose a password you haven't used before." } };
    if (error.code === "weak_password") return { fields: { password: "Use at least 10 characters, with letters and numbers." } };
    return { error: "Your password could not be changed. Please try again." };
  }
  await supabase.rpc("member_password_changed");
  // Staff choosing their first password go on to add their photo (Stage 10c-3); they can skip.
  const first = me[0] as { must_change_password: boolean; role: Role; photo_path: string | null };
  if (first.must_change_password && !first.photo_path && !["parent", "student"].includes(first.role)) {
    return { goTo: "/your-photo?first=1" };
  }
  return { goTo: "/home?password=changed" };
}

// ---------- People (proprietor and school admins) ----------

export async function addPerson(_prev: FormState, form: FormData): Promise<FormState> {
  const fullName = String(form.get("full_name") ?? "").trim();
  const login = parseLoginId(String(form.get("login") ?? ""));
  const role = String(form.get("role") ?? "") as Role;

  const fields: Record<string, string> = {};
  if (fullName.length < 2 || fullName.length > 120) fields.full_name = "Enter their full name.";
  if (!login) fields.login = "Enter an email address or a Nigerian phone number, for example 0803 123 4567.";
  if (!ROLES.includes(role)) fields.role = "Choose what they do at the school.";
  if (Object.keys(fields).length > 0) return { error: "Check the highlighted details.", fields };

  const supabase = await createSessionClient();
  // 1. May I add this role? (Checked before any account is created.)
  const { error: notAllowed } = await supabase.rpc("people_check_add", { p_role: role });
  if (notAllowed) return { error: explain(notAllowed) };

  // 2. Create their sign-in account with a temporary password.
  const contact = login!.kind === "email" ? { email: login!.email } : { phone: login!.phone };
  const account = await createSignInAccount(contact);
  if ("error" in account) {
    return account.error === "taken"
      ? { error: "Check the highlighted details.", fields: { login: "This email or phone number already has a Wardwise account." } }
      : { error: "The account could not be created. Please try again." };
  }

  // 3. Attach it to this school (the database checks everything again and logs it).
  const { error } = await supabase.rpc("people_add", {
    p_user_id: account.userId,
    p_full_name: fullName,
    p_email: "email" in contact ? contact.email : null,
    p_phone: "phone" in contact ? contact.phone : null,
    p_role: role,
  });
  if (error) {
    await removeUnusedAccount(account.userId);
    return { error: explain(error) };
  }
  return { temporaryPassword: account.temporaryPassword, personId: account.userId };
}

export async function changeRole(userId: string, _prev: FormState, form: FormData): Promise<FormState> {
  const role = String(form.get("role") ?? "") as Role;
  if (!ROLES.includes(role)) return { error: "Choose a role." };
  const supabase = await createSessionClient();
  const { error } = await supabase.rpc("people_set_role", { p_user_id: userId, p_role: role });
  if (error) return { error: explain(error) };
  return { goTo: `/people/${userId}?saved=role` };
}

export async function setAccountStatus(userId: string, status: "active" | "disabled"): Promise<FormState> {
  const supabase = await createSessionClient();
  const { error } = await supabase.rpc("people_set_status", { p_user_id: userId, p_status: status });
  if (error) return { error: explain(error) };
  // Also block or unblock their sign-in account, so no new session can start.
  await setSignInBlocked(userId, status === "disabled");
  return { goTo: `/people/${userId}?saved=${status}` };
}

/** Stage 10: the proprietor resets a school admin's two-step sign-in (a lost phone and lost codes). */
export async function resetTwoStep(userId: string): Promise<FormState> {
  const supabase = await createSessionClient();
  const { error } = await supabase.rpc("people_reset_two_step", { p_user_id: userId });
  if (error) return { error: explain(error) };
  return { goTo: `/people/${userId}?saved=two_step` };
}

export async function newTemporaryPassword(userId: string): Promise<FormState> {
  const supabase = await createSessionClient();
  const { error } = await supabase.rpc("people_prepare_temporary_password", { p_user_id: userId });
  if (error) return { error: explain(error) };
  const password = await setTemporaryPassword(userId);
  if (!password) return { error: "The temporary password could not be set. Please try again." };
  return { temporaryPassword: password };
}
