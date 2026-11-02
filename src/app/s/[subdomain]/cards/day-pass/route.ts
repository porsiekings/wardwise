import { buildCardsPdf } from "@/lib/id-card-pdf";
import { dayOf } from "@/lib/gate";
import { getPublicSchool } from "@/lib/schools";
import { createSessionClient } from "@/lib/supabase/server";
import { getSite } from "@/lib/website";
import { logoForCard, photoForCard } from "../card-assets";

// GET /cards/day-pass?student=<id>
// A one-day pass for a student who forgot their card (FR-4.5). day_pass_issue() lets only the
// school's proprietor and admins through, makes a new code that works today only, and writes
// the audit line. Like ID cards, the code appears only inside the printed QR.

type Row = {
  token: string;
  valid_on: string;
  full_name: string;
  admission_no: string;
  class_label: string | null;
  photo_path: string | null;
};

export async function GET(request: Request, ctx: RouteContext<"/s/[subdomain]/cards/day-pass">) {
  const { subdomain } = await ctx.params;
  const student = new URL(request.url).searchParams.get("student") ?? "";
  if (!/^[0-9a-f-]{36}$/.test(student)) return new Response("Choose a student.", { status: 400 });

  const school = await getPublicSchool(subdomain);
  if (!school) return new Response("School not found.", { status: 404 });

  const supabase = await createSessionClient();
  const { data: me } = await supabase.rpc("member_me", { p_subdomain: subdomain });
  if (!(me as unknown[] | null)?.length) {
    return new Response(null, { status: 303, headers: { Location: "/sign-in" } });
  }

  const { data, error } = await supabase.rpc("day_pass_issue", { p_student_id: student });
  if (error) {
    return error.code === "42501"
      ? new Response("Only the proprietor or a school admin can print a day pass.", { status: 403 })
      : new Response(null, { status: 303, headers: { Location: `/students/${student}?saved=pass-failed&tab=card` } });
  }
  const row = (data as Row[])[0];

  const [site, logoPng, photoJpeg] = await Promise.all([getSite(subdomain), logoForCard(school.logo_path), photoForCard(row.photo_path)]);
  const pdf = await buildCardsPdf(
    [
      {
        token: row.token,
        fullName: row.full_name,
        admissionNo: row.admission_no,
        classLabel: row.class_label,
        photoJpeg,
        dayPass: `Day pass: ${dayOf(row.valid_on)} only`,
      },
    ],
    {
      name: school.name,
      brand: school.brand_color,
      tint: school.tint_color,
      logoPng,
      address: site?.settings.address ?? null,
      phone: site?.settings.phone ?? null,
      yearName: null,
    },
    "sheet",
  );

  return new Response(Buffer.from(pdf), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="${subdomain}-day-pass-${row.valid_on}.pdf"`,
      "Cache-Control": "no-store, private",
    },
  });
}
