import sharp from "sharp";
import { buildCardsPdf, type CardData, type CardFormat } from "@/lib/id-card-pdf";
import { getPublicSchool } from "@/lib/schools";
import { downloadStudentPhoto } from "@/lib/supabase/admin";
import { createSessionClient } from "@/lib/supabase/server";
import { getSite, photoUrl } from "@/lib/website";

// GET /cards/print?which=class&class=<id>&format=sheet
// Builds the ID card PDF. cards_for_print() lets only the school's proprietor and admins
// through, returns only their own school's working cards, marks them printed and writes
// the audit line. The PDF is never stored: it is made fresh and downloaded once.

type Row = {
  token: string;
  full_name: string;
  admission_no: string;
  class_label: string | null;
  photo_path: string | null;
};

const back = (message: string) =>
  new Response(null, { status: 303, headers: { Location: `/cards?print=${encodeURIComponent(message)}` } });

/** Photos are stored as WebP; PDFs take JPEG. Cropped to the card's 4:5 photo box. */
async function photoForCard(path: string | null) {
  if (!path) return null;
  const file = await downloadStudentPhoto(path);
  if (!file) return null;
  try {
    return new Uint8Array(await sharp(file).resize(400, 500, { fit: "cover" }).jpeg({ quality: 85 }).toBuffer());
  } catch {
    return null;
  }
}

async function logoForCard(path: string | null) {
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

export async function GET(request: Request, ctx: RouteContext<"/s/[subdomain]/cards/print">) {
  const { subdomain } = await ctx.params;
  const params = new URL(request.url).searchParams;
  const which = params.get("which") ?? "";
  const format: CardFormat = params.get("format") === "single" ? "single" : "sheet";
  const uuid = (v: string | null) => (v && /^[0-9a-f-]{36}$/.test(v) ? v : null);

  const school = await getPublicSchool(subdomain);
  if (!school) return new Response("School not found.", { status: 404 });

  const supabase = await createSessionClient();
  const { data: me } = await supabase.rpc("member_me", { p_subdomain: subdomain });
  if (!(me as unknown[] | null)?.length) {
    return new Response(null, { status: 303, headers: { Location: "/sign-in" } });
  }

  const { data, error } = await supabase.rpc("cards_for_print", {
    p_which: which,
    p_class_id: uuid(params.get("class")),
    p_student_id: uuid(params.get("student")),
  });
  if (error) {
    return error.code === "42501"
      ? new Response("Only the proprietor or a school admin can print ID cards.", { status: 403 })
      : back("failed");
  }
  const rows = (data as Row[] | null) ?? [];
  if (rows.length === 0) return back("none");

  const [site, { data: year }, logoPng, photos] = await Promise.all([
    getSite(subdomain),
    supabase.from("academic_year").select("name").eq("is_current", true).maybeSingle(),
    logoForCard(school.logo_path),
    Promise.all(rows.map((r) => photoForCard(r.photo_path))),
  ]);

  const cards: CardData[] = rows.map((r, i) => ({
    token: r.token,
    fullName: r.full_name,
    admissionNo: r.admission_no,
    classLabel: r.class_label,
    photoJpeg: photos[i],
  }));
  const pdf = await buildCardsPdf(
    cards,
    {
      name: school.name,
      brand: school.brand_color,
      tint: school.tint_color,
      logoPng,
      address: site?.settings.address ?? null,
      phone: site?.settings.phone ?? null,
      yearName: (year as { name: string } | null)?.name ?? null,
    },
    format,
  );

  const label = (which === "student" ? rows[0].full_name : which === "class" ? (rows[0].class_label ?? "class") : which)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
  return new Response(Buffer.from(pdf), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="${subdomain}-id-cards-${label || "cards"}.pdf"`,
      // Card codes must never sit in a shared cache.
      "Cache-Control": "no-store, private",
    },
  });
}
