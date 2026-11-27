import { buildReportCardPdf, type ReportLine, type ReportSummary } from "@/lib/report-card-pdf";
import { DEFAULT_GRADING, type Band } from "@/lib/grading";
import { getPublicSchool } from "@/lib/schools";
import { createSessionClient } from "@/lib/supabase/server";
import { getSite } from "@/lib/website";
import { logoForCard } from "../../../../../cards/card-assets";

// GET /children/<student>/results/<term>/pdf: the term's result as an A4 PDF (step 8).
// child_result_summary() lets through only the child's parents, the student, their class teacher
// and the office, and families only once the result is published. Never stored or cached.

export async function GET(_request: Request, ctx: RouteContext<"/s/[subdomain]/children/[studentId]/results/[termId]/pdf">) {
  const { subdomain, studentId, termId } = await ctx.params;
  const uuid = /^[0-9a-f-]{36}$/;
  if (!uuid.test(studentId) || !uuid.test(termId)) return new Response("Not found.", { status: 404 });
  const school = await getPublicSchool(subdomain);
  if (!school) return new Response("School not found.", { status: 404 });

  const supabase = await createSessionClient();
  const { data: me } = await supabase.rpc("member_me", { p_subdomain: subdomain });
  if (!(me as unknown[] | null)?.length) return new Response(null, { status: 303, headers: { Location: "/sign-in" } });

  const [{ data: sum }, { data: lineData }, { data: grading }] = await Promise.all([
    supabase.rpc("child_result_summary", { p_student: studentId, p_term: termId }),
    supabase.rpc("child_result_lines", { p_student: studentId, p_term: termId }),
    supabase.from("grading").select("bands").maybeSingle(),
  ]);
  const r = (sum as ReportSummary[] | null)?.[0];
  if (!r) return new Response(null, { status: 303, headers: { Location: `/children/${studentId}` } });

  const [site, logoPng] = await Promise.all([getSite(subdomain), logoForCard(school.logo_path)]);
  const pdf = await buildReportCardPdf(
    {
      name: school.name,
      brand: school.brand_color,
      motto: site?.settings.motto ?? null,
      address: site?.settings.address ?? null,
      phone: site?.settings.phone ?? null,
      logoPng,
    },
    r,
    (lineData as ReportLine[] | null) ?? [],
    ((grading as { bands: Band[] } | null)?.bands ?? DEFAULT_GRADING.bands),
  );
  const file = `${r.full_name}-${["", "first", "second", "third"][r.term_number] ?? "term"}-term-result`
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
  return new Response(Buffer.from(pdf), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="${file}.pdf"`,
      // A child's result must never sit in a shared cache.
      "Cache-Control": "no-store, private",
    },
  });
}
