"use server";

import { createSessionClient } from "@/lib/supabase/server";
import type { FormState } from "../actions";

// Two-step verification for proprietors and school admins (Stage 10). Supabase Auth keeps the
// authenticator's secret; a sign-in that passes the code is raised to "aal2", which the
// database requires before it shows them anything of the school's.

export type SetupStart = { factorId?: string; qr?: string; secret?: string; error?: string };
export type TwoStepState = FormState & { codes?: string[] };

const WRONG_CODE = "That code didn't work. Check the 6 digits in your authenticator app and try again.";
const sixDigits = (form: FormData) => String(form.get("code") ?? "").replace(/\D/g, "");

/** Step 1 of setting up: a new authenticator, shown as a QR code (and as text for typing). */
export async function startSetup(): Promise<SetupStart> {
  const supabase = await createSessionClient();
  const { data: factors } = await supabase.auth.mfa.listFactors();
  if (factors?.totp.some((f) => f.status === "verified")) return { error: "Two-step verification is already set up." };
  // Any half-finished set-up is cleared first.
  for (const f of factors?.all ?? []) {
    if (f.status !== "verified") await supabase.auth.mfa.unenroll({ factorId: f.id });
  }
  const { data, error } = await supabase.auth.mfa.enroll({
    factorType: "totp",
    issuer: "Wardwise",
    friendlyName: `Authenticator ${new Date().toISOString().slice(0, 16)}`,
  });
  if (error || !data) return { error: "Two-step set-up couldn't start. Please try again." };
  return { factorId: data.id, qr: data.totp.qr_code, secret: data.totp.secret };
}

/** Step 2: the first code from the app proves it works; then 10 backup codes, shown once. */
export async function finishSetup(factorId: string, _prev: TwoStepState, form: FormData): Promise<TwoStepState> {
  const code = sixDigits(form);
  if (code.length !== 6) return { fields: { code: "Enter the 6 digits shown in your authenticator app." } };
  const supabase = await createSessionClient();
  const { error } = await supabase.auth.mfa.challengeAndVerify({ factorId, code });
  if (error) return { fields: { code: WRONG_CODE } };
  const { data: codes, error: codesError } = await supabase.rpc("two_step_backup_codes_new");
  if (codesError) return { error: "Two-step is set up, but the backup codes couldn't be made. Make new ones from Settings." };
  return { codes: codes as string[] };
}

/** At each sign-in: today's code from the app. */
export async function verifyCode(subdomain: string, _prev: TwoStepState, form: FormData): Promise<TwoStepState> {
  const code = sixDigits(form);
  if (code.length !== 6) return { fields: { code: "Enter the 6 digits shown in your authenticator app." } };
  const supabase = await createSessionClient();
  const { data: factors } = await supabase.auth.mfa.listFactors();
  const factor = factors?.totp.find((f) => f.status === "verified");
  if (!factor) return { goTo: "/two-step" };
  const { error } = await supabase.auth.mfa.challengeAndVerify({ factorId: factor.id, code });
  if (error) return { fields: { code: WRONG_CODE } };
  const { data: me } = await supabase.rpc("member_me", { p_subdomain: subdomain });
  const mustChange = (me as { must_change_password: boolean }[] | null)?.[0]?.must_change_password;
  // From a "forgot password" link, they go on to choose their new password.
  return { goTo: mustChange || form.get("next") === "password" ? "/change-password" : "/home" };
}

/** A lost phone: a backup code removes the old authenticator, so a new one can be set up. */
export async function redeemBackupCode(_prev: TwoStepState, form: FormData): Promise<TwoStepState> {
  const code = String(form.get("backup") ?? "").trim();
  if (!code) return { fields: { backup: "Enter one of your backup codes, for example ABCD-2345." } };
  const supabase = await createSessionClient();
  const { data, error } = await supabase.rpc("two_step_use_backup_code", { p_code: code });
  if (error) return { error: error.code === "P0001" ? error.message : "Something went wrong. Please try again." };
  if (data !== true) return { fields: { backup: "That backup code didn't work, or it has been used already." } };
  return { goTo: "/two-step?lost=1" };
}

/** From Settings: new backup codes (the old ones stop working). */
export async function newBackupCodes(): Promise<TwoStepState> {
  const supabase = await createSessionClient();
  const { data, error } = await supabase.rpc("two_step_backup_codes_new");
  if (error) return { error: "New backup codes couldn't be made. Please try again." };
  return { codes: data as string[] };
}
