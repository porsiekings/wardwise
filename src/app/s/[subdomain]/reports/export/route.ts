import { attendancePdf, attendanceXlsx } from "@/lib/attendance-export";
import { getPublicSchool } from "@/lib/schools";
import { createSessionClient } from "@/lib/supabase/server";
import { loadReport, readReport } from "../report-query";

// GET /reports/export?range=week&class=<id>&format=xlsx|pdf
// The same report as the Reports page, as Excel or an A4 PDF (FR-7.3). The database lets only
// the proprietor, admins and (for their own class) teachers through. Every download is logged.

export async function GET(request: Request, ctx: RouteContext<"/s/[subdomain]/reports/export">) {
  const { subdomain } = await ctx.params;
  const raw = Object.fromEntries(new URL(request.url).searchParams);
  const format = raw.format === "pdf" ? "pdf" : "xlsx";
  const school = await getPublicSchool(subdomain);
  if (!school) return new Response("School not found.", { status: 404 });

  const supabase = await createSessionClient();
  const { data: me } = await supabase.rpc("member_me", { p_subdomain: subdomain });
  const member = (me as { user_id: string; role: string }[] | null)?.[0];
  if (!member) return new Response(null, { status: 303, headers: { Location: "/sign-in" } });
  const manager = member.role === "proprietor" || member.role === "school_admin";

  const q = await readReport(supabase, raw, manager, member.user_id);
  const report = await loadReport(supabase, q);
  if (report.error) {
    return report.error.code === "42501"
      ? new Response("Only the proprietor, school admins and class teachers can download attendance.", { status: 403 })
      : new Response("The report couldn't be made. Try again.", { status: 500 });
  }
  await supabase.rpc("attendance_report_logged", { p_what: report.title, p_from: q.from, p_to: q.to, p_format: format });

  const meta = { school: school.name, brand: school.brand_color, title: report.title, range: report.range, note: report.note };
  const name = `${subdomain}-${report.title.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-${q.from}-to-${q.to}`;
  const body = format === "pdf" ? await attendancePdf(meta, report.table) : await attendanceXlsx(meta, report.table);
  return new Response(Buffer.from(body), {
    headers: {
      "Content-Type": format === "pdf" ? "application/pdf" : "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="${name}.${format}"`,
      // Children's records must never sit in a shared cache.
      "Cache-Control": "no-store, private",
    },
  });
}
