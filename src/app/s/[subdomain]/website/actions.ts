"use server";

import { updateTag } from "next/cache";
import { isEmail, normalisePhone } from "@/lib/login-id";
import { schoolTag } from "@/lib/schools";
import { createSessionClient } from "@/lib/supabase/server";
import { websiteTag } from "@/lib/website";
import { checkSection, type SectionKey, LIMITS } from "@/lib/website-sections";

// Website editor actions. The database's access rules decide who may change what
// (only the proprietor and school admins of THIS school); every change is audit-logged
// by the database itself. These actions tidy and check the input, then refresh the
// public pages straight away.

export type EditorState = { error?: string; errors?: string[]; fields?: Record<string, string>; notice?: string; goTo?: string; path?: string };

const PHOTO_KINDS = ["logo", "prints", "day", "life", "news", "gallery"] as const;
export type PhotoKind = (typeof PHOTO_KINDS)[number];
const MAX_BYTES = 3 * 1024 * 1024;
const TYPES: Record<string, string> = { "image/webp": "webp", "image/jpeg": "jpg", "image/png": "png" };

async function adminSchool() {
  const supabase = await createSessionClient();
  const [{ data: schoolId }, { data: isAdmin }] = await Promise.all([
    supabase.rpc("my_school_id"),
    supabase.rpc("is_school_admin"),
  ]);
  return { supabase, schoolId: (schoolId as string | null) ?? null, isAdmin: !!isAdmin };
}

const NOT_ALLOWED = "Only the proprietor or a school admin can change the website.";
const SAVE_FAILED = "That couldn't be saved. Check your internet connection and try again.";

function refresh(subdomain: string) {
  updateTag(websiteTag(subdomain));
}

// ---------- Photos ----------

/** Stores a photo the browser has already shrunk, after the permission confirmation. */
export async function uploadPhoto(kind: PhotoKind, form: FormData): Promise<EditorState> {
  if (!PHOTO_KINDS.includes(kind)) return { error: "Unknown photo type." };
  const file = form.get("file");
  if (form.get("permission") !== "yes") {
    return { error: "Tick the box to confirm you have permission to publish this photo." };
  }
  if (!(file instanceof File) || file.size === 0) return { error: "Choose a photo first." };
  if (!TYPES[file.type]) return { error: "Use a photo (JPG, PNG or WebP)." };
  if (file.size > MAX_BYTES) return { error: "That photo is too big. Try a smaller one." };

  const { supabase, schoolId, isAdmin } = await adminSchool();
  if (!schoolId || !isAdmin) return { error: NOT_ALLOWED };
  const path = `${schoolId}/${kind}/${crypto.randomUUID()}.${TYPES[file.type]}`;
  const { error } = await supabase.storage.from("school-website").upload(path, file, { contentType: file.type });
  if (error) return { error: SAVE_FAILED };
  const { error: noted } = await supabase.rpc("website_note_upload", { p_path: path, p_permission_confirmed: true });
  if (noted) {
    await supabase.storage.from("school-website").remove([path]);
    return { error: noted.message };
  }
  return { path };
}

// ---------- School details and logo ----------

export async function saveDetails(subdomain: string, _prev: EditorState, form: FormData): Promise<EditorState> {
  const text = (k: string) => String(form.get(k) ?? "").trim();
  const fields: Record<string, string> = {};
  const motto = text("motto");
  const welcome = text("welcome");
  const address = text("address");
  const hours = text("office_hours");
  const email = text("email");
  const phone = text("phone");
  const whatsapp = text("whatsapp");
  const facebook = text("facebook_url");
  const instagram = text("instagram_url");

  if (motto.length > 120) fields.motto = "Keep the motto under 120 characters.";
  if (welcome.length > 400) fields.welcome = "Keep the welcome under 400 characters.";
  if (address.length > 300) fields.address = "Keep the address under 300 characters.";
  if (hours.length > 200) fields.office_hours = "Keep this under 200 characters.";
  if (email && !isEmail(email)) fields.email = "Enter an email address, for example office@school.com.";
  const phoneN = phone ? normalisePhone(phone) : null;
  if (phone && !phoneN) fields.phone = "Enter a Nigerian phone number, for example 0803 123 4567.";
  const whatsappN = whatsapp ? normalisePhone(whatsapp) : null;
  if (whatsapp && !whatsappN) fields.whatsapp = "Enter a Nigerian phone number, for example 0803 123 4567.";
  if (facebook && !/^https:\/\//.test(facebook)) fields.facebook_url = "Paste the full link, starting with https://";
  if (instagram && !/^https:\/\//.test(instagram)) fields.instagram_url = "Paste the full link, starting with https://";
  if (Object.keys(fields).length) return { error: "Check the highlighted details.", fields };

  const { supabase, schoolId, isAdmin } = await adminSchool();
  if (!schoolId || !isAdmin) return { error: NOT_ALLOWED };
  const { error } = await supabase.from("website_settings").upsert({
    school_id: schoolId,
    motto: motto || null,
    welcome: welcome || null,
    address: address || null,
    office_hours: hours || null,
    email: email ? email.toLowerCase() : null,
    phone: phoneN,
    whatsapp: whatsappN,
    facebook_url: facebook || null,
    instagram_url: instagram || null,
    updated_at: new Date().toISOString(),
  });
  if (error) return { error: SAVE_FAILED };
  refresh(subdomain);
  return { notice: "Saved. Your website shows the new details now." };
}

export async function setLogo(subdomain: string, path: string | null): Promise<EditorState> {
  const supabase = await createSessionClient();
  const { error } = await supabase.rpc("website_set_logo", { p_logo_path: path });
  if (error) return { error: error.code === "42501" ? error.message : SAVE_FAILED };
  updateTag(schoolTag(subdomain));
  refresh(subdomain);
  return { notice: path ? "Logo saved." : "Logo removed." };
}

// ---------- Homepage sections ----------

export async function saveSection(subdomain: string, key: SectionKey, _prev: EditorState, form: FormData): Promise<EditorState> {
  if (!(key in LIMITS)) return { error: "Unknown section." };
  let raw: unknown;
  try {
    raw = JSON.parse(String(form.get("items") ?? "[]"));
  } catch {
    return { error: "Something went wrong reading the form. Please try again." };
  }
  const checked = checkSection(key, raw);
  if (!checked.ok) return { error: "Check the items below.", errors: checked.errors };

  const { supabase, schoolId, isAdmin } = await adminSchool();
  if (!schoolId || !isAdmin) return { error: NOT_ALLOWED };
  const { error } = await supabase
    .from("website_settings")
    .upsert({ school_id: schoolId, [key]: checked.items, updated_at: new Date().toISOString() });
  if (error) return { error: SAVE_FAILED };
  refresh(subdomain);
  return { notice: "Saved. Your homepage shows the changes now." };
}

// ---------- About and Admissions pages ----------

export async function savePage(subdomain: string, page: "about" | "admissions", _prev: EditorState, form: FormData): Promise<EditorState> {
  const body = String(form.get("body") ?? "").replace(/\r\n/g, "\n").trim();
  if (body.length > 20000) return { error: "This page is too long. Keep it under 20,000 characters." };
  const { supabase, schoolId, isAdmin } = await adminSchool();
  if (!schoolId || !isAdmin) return { error: NOT_ALLOWED };
  const { error } = await supabase
    .from("website_page")
    .upsert({ school_id: schoolId, page, body, updated_at: new Date().toISOString() });
  if (error) return { error: SAVE_FAILED };
  refresh(subdomain);
  return { notice: "Saved. The page shows your changes now." };
}

// ---------- News and events ----------

export async function saveNews(subdomain: string, postId: string | null, _prev: EditorState, form: FormData): Promise<EditorState> {
  const title = String(form.get("title") ?? "").trim();
  const body = String(form.get("body") ?? "").replace(/\r\n/g, "\n").trim();
  const eventDate = String(form.get("event_date") ?? "").trim();
  const imagePath = String(form.get("image_path") ?? "").trim();
  const imageAlt = String(form.get("image_alt") ?? "").trim();
  const publish = form.get("intent") === "publish";

  const fields: Record<string, string> = {};
  if (title.length < 3 || title.length > 140) fields.title = "Write a title (3 to 140 characters).";
  if (body.length > 20000) fields.body = "Keep the story under 20,000 characters.";
  if (eventDate && !/^\d{4}-\d{2}-\d{2}$/.test(eventDate)) fields.event_date = "Choose a date, or leave it empty.";
  if (imagePath && (imageAlt.length < 3 || imageAlt.length > 200)) {
    fields.image_alt = "Describe the photo in a few words, for people who can't see it.";
  }
  if (Object.keys(fields).length) return { error: "Check the highlighted details.", fields };

  const { supabase, schoolId, isAdmin } = await adminSchool();
  if (!schoolId || !isAdmin) return { error: NOT_ALLOWED };
  const row = {
    title,
    body,
    event_date: eventDate || null,
    image_path: imagePath || null,
    image_alt: imagePath ? imageAlt : null,
    updated_at: new Date().toISOString(),
    ...(publish ? { status: "published", published_at: new Date().toISOString() } : {}),
  };
  const result = postId
    ? await supabase.from("news_post").update(row).eq("id", postId).eq("school_id", schoolId).select("id").single()
    : await supabase.from("news_post").insert({ ...row, school_id: schoolId }).select("id").single();
  if (result.error || !result.data) return { error: SAVE_FAILED };
  refresh(subdomain);
  return { goTo: `/website/news/${result.data.id}?saved=${publish ? "published" : postId ? "saved" : "created"}` };
}

export async function unpublishNews(subdomain: string, postId: string): Promise<EditorState> {
  const { supabase, schoolId, isAdmin } = await adminSchool();
  if (!schoolId || !isAdmin) return { error: NOT_ALLOWED };
  const { data, error } = await supabase
    .from("news_post")
    .update({ status: "draft", published_at: null })
    .eq("id", postId)
    .eq("school_id", schoolId)
    .select("id");
  if (error || !data?.length) return { error: SAVE_FAILED };
  refresh(subdomain);
  return { goTo: `/website/news/${postId}?saved=unpublished` };
}

export async function deleteNews(subdomain: string, postId: string): Promise<EditorState> {
  const { supabase, schoolId, isAdmin } = await adminSchool();
  if (!schoolId || !isAdmin) return { error: NOT_ALLOWED };
  const { data, error } = await supabase.from("news_post").delete().eq("id", postId).eq("school_id", schoolId).select("id");
  if (error || !data?.length) return { error: SAVE_FAILED };
  refresh(subdomain);
  return { goTo: "/website/news?saved=deleted" };
}

// ---------- Gallery ----------

export async function addGalleryPhoto(subdomain: string, path: string, caption: string): Promise<EditorState> {
  const c = caption.trim();
  if (c.length < 3 || c.length > 200) return { error: "Write a short caption (3 to 200 characters)." };
  const { supabase, schoolId, isAdmin } = await adminSchool();
  if (!schoolId || !isAdmin) return { error: NOT_ALLOWED };
  const { data: last } = await supabase
    .from("gallery_photo")
    .select("sort_order")
    .eq("school_id", schoolId)
    .order("sort_order", { ascending: false })
    .limit(1)
    .maybeSingle();
  const { error } = await supabase
    .from("gallery_photo")
    .insert({ school_id: schoolId, image_path: path, caption: c, sort_order: (last?.sort_order ?? 0) + 1 });
  if (error) return { error: SAVE_FAILED };
  refresh(subdomain);
  return { goTo: "/website/gallery?saved=added" };
}

export async function moveGalleryPhoto(subdomain: string, ids: string[]): Promise<EditorState> {
  const { supabase, schoolId, isAdmin } = await adminSchool();
  if (!schoolId || !isAdmin) return { error: NOT_ALLOWED };
  for (const [i, id] of ids.entries()) {
    const { error } = await supabase.from("gallery_photo").update({ sort_order: i }).eq("id", id).eq("school_id", schoolId);
    if (error) return { error: SAVE_FAILED };
  }
  refresh(subdomain);
  return { goTo: "/website/gallery?saved=moved" };
}

export async function removeGalleryPhoto(subdomain: string, id: string): Promise<EditorState> {
  const { supabase, schoolId, isAdmin } = await adminSchool();
  if (!schoolId || !isAdmin) return { error: NOT_ALLOWED };
  const { data, error } = await supabase
    .from("gallery_photo")
    .delete()
    .eq("id", id)
    .eq("school_id", schoolId)
    .select("image_path")
    .single();
  if (error || !data) return { error: SAVE_FAILED };
  await supabase.storage.from("school-website").remove([data.image_path]);
  refresh(subdomain);
  return { goTo: "/website/gallery?saved=removed" };
}
