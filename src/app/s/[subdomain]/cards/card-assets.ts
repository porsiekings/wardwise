import "server-only";
import sharp from "sharp";
import { downloadStudentPhoto } from "@/lib/supabase/admin";
import { photoUrl } from "@/lib/website";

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
