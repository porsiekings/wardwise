import "server-only";
import sharp from "sharp";
import { downloadStudentPhoto } from "@/lib/supabase/admin";
import type { SupabaseClient } from "@supabase/supabase-js";
import { houseColours, isDesignId, type DesignId } from "@/lib/card-designs";
import type { PreviewSchool } from "./card-preview";
import type { CardSchool } from "@/lib/id-card-pdf";
import type { PublicSchool } from "@/lib/schools";
import { getSite, photoUrl } from "@/lib/website";

// Pictures for printed ID cards and day passes.

/** Photos are stored as WebP; PDFs take JPEG. Cropped to the card's 4:5 photo box. */
export async function photoForCard(path: string | null) {
  if (!path) return null;
  const file = await downloadStudentPhoto(path);
  if (!file) return null;
  try {
    return new Uint8Array(await sharp(file).resize(400, 500, { fit: "cover" }).jpeg({ quality: 85 }).toBuffer());
  } catch {
    return null;
  }
}

export async function logoForCard(path: string | null) {
  if (!path) return null;
  try {
    const res = await fetch(photoUrl(path));
    if (!res.ok) return null;
    const png = await sharp(Buffer.from(await res.arrayBuffer())).resize(256, 256, { fit: "inside" }).png().toBuffer();
    return new Uint8Array(png);
  } catch {
    return null;
  }
}

/** Everything about the school that a printed card shows, in the school's chosen design. */
export async function schoolForCard(
  supabase: SupabaseClient,
  school: PublicSchool,
  yearName: string | null,
): Promise<CardSchool> {
  const [site, logoPng, { data: design }] = await Promise.all([
    getSite(school.subdomain),
    logoForCard(school.logo_path),
    supabase.rpc("card_design"),
  ]);
  return {
    name: school.name,
    brand: school.brand_color,
    tint: school.tint_color,
    logoPng,
    address: site?.settings.address ?? null,
    phone: site?.settings.phone ?? null,
    yearName,
    motto: site?.settings.motto ?? null,
    houses: houseColours(site?.sections.houses, school.brand_color),
    design: isDesignId(design) ? design : "classic",
  };
}

/** The school's chosen design and what the on-screen card pictures show. */
export async function cardLook(supabase: SupabaseClient, school: PublicSchool): Promise<{ design: DesignId; preview: PreviewSchool }> {
  const [site, { data: design }] = await Promise.all([getSite(school.subdomain), supabase.rpc("card_design")]);
  return {
    design: isDesignId(design) ? design : "classic",
    preview: {
      name: school.name,
      motto: site?.settings.motto ?? null,
      logoUrl: school.logo_path ? photoUrl(school.logo_path) : null,
      houses: houseColours(site?.sections.houses, school.brand_color),
    },
  };
}
