import "server-only";
import { createClient } from "@supabase/supabase-js";
import { phoneSignInEmail } from "@/lib/login-id";
import { temporaryPassword } from "@/lib/passwords";

// Uses the server's secret key, which can create and switch off sign-in accounts.
// "server-only" makes the build fail if this file is ever pulled into browser code.
// It never decides who may do what: the database functions check that first.
function adminClient() {
  return createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SECRET_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

/** Creates a sign-in account with a temporary password. Email or (Nigerian) phone. */
export async function createSignInAccount(contact: { email?: string; phone?: string }) {
  const password = temporaryPassword();
  const { data, error } = await adminClient().auth.admin.createUser({
    email: contact.email ?? phoneSignInEmail(contact.phone!),
    email_confirm: true,
    ...(contact.phone ? { phone: contact.phone, phone_confirm: true } : {}),
    password,
  });
  if (error || !data.user) {
    const taken = error?.code === "email_exists" || error?.code === "phone_exists";
    return { error: taken ? "taken" : "failed" } as const;
  }
  return { userId: data.user.id, temporaryPassword: password } as const;
}

/** Removes an account that was created but could not be attached to a school. */
export async function removeUnusedAccount(userId: string) {
  await adminClient().auth.admin.deleteUser(userId);
}

export async function setTemporaryPassword(userId: string) {
  const password = temporaryPassword();
  const { error } = await adminClient().auth.admin.updateUserById(userId, { password });
  return error ? null : password;
}

/** Switching off also blocks the sign-in account, so no new sessions can start. */
export async function setSignInBlocked(userId: string, blocked: boolean) {
  await adminClient().auth.admin.updateUserById(userId, { ban_duration: blocked ? "876000h" : "none" });
}

/**
 * Short-lived links (10 minutes) to private student photos (PRD 12). Call only with
 * paths the person was already allowed to see by the database's access rules.
 */
export async function signStudentPhotos(paths: string[]): Promise<Record<string, string>> {
  return signPhotos("student-photos", paths);
}

/** The same for staff photos (Stage 10c-3): only paths the database already showed this person. */
export async function signStaffPhotos(paths: string[]): Promise<Record<string, string>> {
  return signPhotos("staff-photos", paths);
}

/**
 * Staff certificates (step 6): a two-minute link to one document. Call only with a path that
 * staff_record_file() returned, which has already checked the person may open it and logged it.
 */
export async function signStaffRecord(path: string): Promise<string | null> {
  const { data } = await adminClient().storage.from("staff-records").createSignedUrl(path, 120);
  return data?.signedUrl ?? null;
}

/** Deletes student photo files the database has just let go of (a replaced or turned-down photo; step 9). */
export async function removeStudentPhotoFiles(paths: string[]) {
  const unique = [...new Set(paths.filter(Boolean))];
  if (unique.length) await adminClient().storage.from("student-photos").remove(unique);
}

/** Deletes certificate documents whose records the database has just removed (paths it returned). */
export async function removeStaffRecordFiles(paths: string[]) {
  const unique = [...new Set(paths.filter(Boolean))];
  if (unique.length) await adminClient().storage.from("staff-records").remove(unique);
}

async function signPhotos(bucket: string, paths: string[]): Promise<Record<string, string>> {
  const unique = [...new Set(paths.filter(Boolean))];
  if (!unique.length) return {};
  const { data } = await adminClient().storage.from(bucket).createSignedUrls(unique, 600);
  const links: Record<string, string> = {};
  for (const d of data ?? []) if (d.path && d.signedUrl) links[d.path] = d.signedUrl;
  return links;
}

/** A private student photo's file, for printing on ID cards (call only with paths the database returned to an admin). */
export async function downloadStudentPhoto(path: string): Promise<Uint8Array | null> {
  const { data } = await adminClient().storage.from("student-photos").download(path);
  return data ? new Uint8Array(await data.arrayBuffer()) : null;
}

// ---------- Password reset by SMS code (Stage 7; the codes go through the practice sender) ----------

/** Queues a code for an active account at this school with this phone. Says nothing either way. */
export async function requestPhoneCode(subdomain: string, phone: string) {
  await adminClient().rpc("phone_reset_request", { p_subdomain: subdomain, p_phone: phone });
}

/** The account whose code this is, or null (wrong, used, expired or tried 5 times). */
export async function verifyPhoneCode(subdomain: string, phone: string, code: string): Promise<string | null> {
  const { data } = await adminClient().rpc("phone_reset_verify", { p_subdomain: subdomain, p_phone: phone, p_code: code });
  return (data as string | null) ?? null;
}

export async function setNewPassword(userId: string, password: string) {
  const { error } = await adminClient().auth.admin.updateUserById(userId, { password });
  return error;
}

/**
 * The latest practice code sent to this phone, shown on screen ONLY when SHOW_PRACTICE_CODES=1
 * (local practice and tests). A real deployment never sets it.
 */
export async function practiceCode(phone: string): Promise<string | null> {
  if (process.env.SHOW_PRACTICE_CODES !== "1") return null;
  const { data } = await adminClient()
    .from("message")
    .select("body")
    .eq("kind", "password_code")
    .eq("to_phone", phone)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  return (data as { body: string } | null)?.body.match(/\b\d{6}\b/)?.[0] ?? null;
}
