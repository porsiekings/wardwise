"use server";

import { updateTag } from "next/cache";
import { schoolTag } from "@/lib/schools";
import { createSessionClient } from "@/lib/supabase/server";

// The school's name, changed by the proprietor (owner, 11 November 2026). The colour and the
// web address stay set by Wardwise. The database checks the role and writes the audit log.

export type NameFormState = { error?: string; fields?: Record<string, string>; goTo?: string };

export async function saveSchoolName(_prev: NameFormState, form: FormData): Promise<NameFormState> {
  const name = String(form.get("name") ?? "").trim();
  const shortName = String(form.get("short_name") ?? "").trim();
  const fields: Record<string, string> = {};
  if (name.length < 2 || name.length > 120) fields.name = "Enter the school's full name (2 to 120 characters).";
  if (shortName.length < 2 || shortName.length > 40) fields.short_name = "Enter a short name (2 to 40 characters).";
  if (Object.keys(fields).length) return { fields };
  const supabase = await createSessionClient();
  const { data, error } = await supabase.rpc("school_name_set", { p_name: name, p_short_name: shortName });
  if (error) {
    return {
      error: error.code === "42501" ? "Only the proprietor can change the school's name." : "That couldn't be saved. Check your internet connection and try again.",
    };
  }
  // The new name shows on every page of the school straight away.
  updateTag(schoolTag(String(data)));
  return { goTo: "/settings?saved=name" };
}
