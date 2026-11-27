"use server";

import { photoProblem, staffPhotoPath } from "@/lib/photo-file";
import { createSessionClient } from "@/lib/supabase/server";

// Photos by parents (step 9). Files go into the school's private folders first; then the database
// checks who may use them and logs it. If the database refuses, the stored file is removed again.

export type FamilyPhotoState = { error?: string; goTo?: string };

const SAVE_FAILED = "The photo could not be saved. Check your internet connection and try again.";

function explain(error: { code?: string; message?: string }) {
  if (["42501", "23514", "P0002"].includes(error.code ?? "") && error.message && !/constraint|violates/.test(error.message)) return error.message;
  return SAVE_FAILED;
}

async function mine() {
  const supabase = await createSessionClient();
  const { data } = await supabase.rpc("my_membership");
  const me = data as { school_id: string | null; user_id: string | null } | null;
  return { supabase, schoolId: me?.school_id ?? null, userId: me?.user_id ?? null };
}

/** A parent's banner picture for their own home (already cropped wide and shrunk on the phone). */
export async function setMyBanner(form: FormData): Promise<FamilyPhotoState> {
  const file = form.get("file");
  const problem = photoProblem(file);
  if (problem) return { error: problem };
  const { supabase, schoolId, userId } = await mine();
  if (!schoolId || !userId) return { goTo: "/sign-in" };
  const path = staffPhotoPath(schoolId, userId, (file as File).type);
  const { error: upload } = await supabase.storage.from("staff-photos").upload(path, file as File, { contentType: (file as File).type });
  if (upload) return { error: SAVE_FAILED };
  const { data: old, error } = await supabase.rpc("member_set_banner", { p_path: path });
  if (error) {
    await supabase.storage.from("staff-photos").remove([path]);
    return { error: explain(error) };
  }
  if (old) await supabase.storage.from("staff-photos").remove([old as string]);
  return { goTo: "/home?saved=banner" };
}

export async function removeMyBanner(): Promise<FamilyPhotoState> {
  const supabase = await createSessionClient();
  const { data: old, error } = await supabase.rpc("member_set_banner", { p_path: null });
  if (error) return { error: explain(error) };
  if (old) await supabase.storage.from("staff-photos").remove([old as string]);
  return { goTo: "/my-profile?saved=banner_removed" };
}

/** A parent removes their own photo (initials show again). */
export async function removeParentPhoto(): Promise<FamilyPhotoState> {
  const supabase = await createSessionClient();
  const { data: old, error } = await supabase.rpc("member_set_photo", { p_path: null });
  if (error) return { error: explain(error) };
  if (old) await supabase.storage.from("staff-photos").remove([old as string]);
  return { goTo: "/my-profile?saved=photo_removed" };
}

/** A parent sends their child's photo, with consent, for the school to approve. */
export async function sendChildPhoto(studentId: string, form: FormData): Promise<FamilyPhotoState> {
  if (form.get("consent") !== "on") return { error: "Tick the box to agree the school may use this photo." };
  const file = form.get("file");
  const problem = photoProblem(file);
  if (problem) return { error: problem };
  const { supabase, schoolId } = await mine();
  if (!schoolId) return { goTo: "/sign-in" };
  const type = (file as File).type;
  const path = `${schoolId}/requests/${studentId}/${crypto.randomUUID()}.${type === "image/png" ? "png" : type === "image/jpeg" ? "jpg" : "webp"}`;
  const { error: upload } = await supabase.storage.from("student-photos").upload(path, file as File, { contentType: type });
  if (upload) return { error: SAVE_FAILED };
  const { data: replaced, error } = await supabase.rpc("photo_request_add", { p_student: studentId, p_path: path, p_consent: true });
  if (error) {
    await removeStudentFiles([path]);
    return { error: explain(error) };
  }
  if (replaced) await removeStudentFiles([replaced as string]);
  return { goTo: `/children/${studentId}?saved=photo_sent` };
}

/** The school approves a parent's photo (it becomes the child's photo) or turns it down with a reason. */
export async function decidePhoto(requestId: string, approve: boolean, form?: FormData): Promise<FamilyPhotoState> {
  const reason = String(form?.get("reason") ?? "").trim();
  if (!approve && reason.length < 2) return { error: 'Say briefly why, for example "Face not clear".' };
  const supabase = await createSessionClient();
  const { data: gone, error } = await supabase.rpc("photo_request_decide", { p_request: requestId, p_approve: approve, p_reason: reason || null });
  if (error) return { error: explain(error) };
  if (gone) await removeStudentFiles([gone as string]);
  return { goTo: `/students/photos?saved=${approve ? "approved" : "rejected"}` };
}

// Removing student photo files needs the server key: the database has already decided they go.
async function removeStudentFiles(paths: string[]) {
  const { removeStudentPhotoFiles } = await import("@/lib/supabase/admin");
  await removeStudentPhotoFiles(paths);
}
