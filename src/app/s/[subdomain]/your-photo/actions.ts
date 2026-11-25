"use server";

import { photoProblem, staffPhotoPath } from "@/lib/photo-file";
import { createSessionClient } from "@/lib/supabase/server";

// Staff photos (Stage 10c-3). The photo is stored in the school's private folder first, then
// the database checks who may set it (member_set_photo / people_set_photo) and logs it.
// If the database refuses, the stored file is removed again.

export type PhotoState = { error?: string; goTo?: string };

const BUCKET = "staff-photos";
const SAVE_FAILED = "The photo could not be saved. Check your internet connection and try again.";

function explain(error: { code?: string; message?: string }) {
  if (error.code === "42501" || error.code === "P0002") return error.message ?? "You can't do this.";
  return SAVE_FAILED;
}

async function store(schoolId: string, userId: string, file: File) {
  const supabase = await createSessionClient();
  const path = staffPhotoPath(schoolId, userId, file.type);
  const { error } = await supabase.storage.from(BUCKET).upload(path, file, { contentType: file.type });
  return { supabase, path: error ? null : path };
}

async function mine() {
  const supabase = await createSessionClient();
  const { data } = await supabase.rpc("my_membership");
  const me = data as { school_id: string | null; user_id: string | null } | null;
  return me?.school_id && me.user_id ? { schoolId: me.school_id, userId: me.user_id } : null;
}

/** Your own photo. `next` is where to go after saving. */
export async function setMyPhoto(next: string, form: FormData): Promise<PhotoState> {
  const file = form.get("file");
  const problem = photoProblem(file);
  if (problem) return { error: problem };
  const me = await mine();
  if (!me) return { goTo: "/sign-in" };

  const { supabase, path } = await store(me.schoolId, me.userId, file as File);
  if (!path) return { error: SAVE_FAILED };
  const { data: old, error } = await supabase.rpc("member_set_photo", { p_path: path });
  if (error) {
    await supabase.storage.from(BUCKET).remove([path]);
    return { error: explain(error) };
  }
  if (old) await supabase.storage.from(BUCKET).remove([old as string]);
  return { goTo: next };
}

export async function removeMyPhoto(): Promise<PhotoState> {
  const supabase = await createSessionClient();
  const { data: old, error } = await supabase.rpc("member_set_photo", { p_path: null });
  if (error) return { error: explain(error) };
  if (old) await supabase.storage.from(BUCKET).remove([old as string]);
  return { goTo: "/your-photo?saved=removed" };
}

/** The proprietor or an admin changes a staff member's photo. */
export async function setPersonPhoto(userId: string, form: FormData): Promise<PhotoState> {
  const file = form.get("file");
  const problem = photoProblem(file);
  if (problem) return { error: problem };
  const me = await mine();
  if (!me) return { goTo: "/sign-in" };

  const { supabase, path } = await store(me.schoolId, userId, file as File);
  if (!path) return { error: SAVE_FAILED };
  const { data: old, error } = await supabase.rpc("people_set_photo", { p_user_id: userId, p_path: path });
  if (error) {
    await supabase.storage.from(BUCKET).remove([path]);
    return { error: explain(error) };
  }
  if (old) await supabase.storage.from(BUCKET).remove([old as string]);
  return { goTo: `/people/${userId}?saved=photo` };
}

export async function removePersonPhoto(userId: string): Promise<PhotoState> {
  const supabase = await createSessionClient();
  const { data: old, error } = await supabase.rpc("people_set_photo", { p_user_id: userId, p_path: null });
  if (error) return { error: explain(error) };
  if (old) await supabase.storage.from(BUCKET).remove([old as string]);
  return { goTo: `/people/${userId}?saved=photo_removed` };
}
