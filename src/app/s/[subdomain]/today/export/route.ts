import { timeText } from "@/lib/attendance";
import { attendanceXlsx } from "@/lib/attendance-export";
import { getPublicSchool } from "@/lib/schools";
import { createSessionClient } from "@/lib/supabase/server";

// GET /today/export?list=absent|in|out
// One of today's lists from Today at the gate, as Excel (FR-14.3). gate_today() lets only the
// proprietor and admins through; the download is logged.

const LISTS = { absent: { state: "none", title: "Not in yet today" }, in: { state: "in", title: "In school today" }, out: { state: "out", title: "Gone home today" } } as const;
type Row = {
  full_name: string;
  class_label: string | null;
  state: string;
  first_in: string | null;
  last_out: string | null;
  is_late: boolean;
  manual: number;
};

export async function GET(request: Request, ctx: RouteContext<"/s/[subdomain]/today/export">) {
  const { subdomain } = await ctx.params;
  const key = (new URL(request.url).searchParams.get("list") ?? "absent") as keyof typeof LISTS;
  const list = LISTS[key] ?? LISTS.absent;
  const school = await getPublicSchool(subdomain);
  if (!school) return new Response("School not found.", { status: 404 });

  const supabase = await createSessionClient();
  const { data: me } = await supabase.rpc("member_me", { p_subdomain: subdomain });
  if (!(me as unknown[] | null)?.length) return new Response(null, { status: 303, headers: { Location: "/sign-in" } });

  const { data, error } = await supabase.rpc("gate_today");
  if (error) {
    return error.code === "42501"
      ? new Response("Only the proprietor or a school admin can download today's lists.", { status: 403 })
      : new Response("The list couldn't be made. Try again.", { status: 500 });
  }
  const today = new Date().toLocaleDateString("en-CA", { timeZone: "Africa/Lagos" });
  await supabase.rpc("attendance_report_logged", { p_what: list.title, p_from: today, p_to: today, p_format: "xlsx" });
  const rows = ((data as Row[] | null) ?? []).filter((r) => r.state === list.state);
  const file = await attendanceXlsx(
    { school: school.name, brand: school.brand_color, title: list.title, range: new Date().toLocaleDateString("en-GB", { timeZone: "Africa/Lagos", dateStyle: "full" }), note: `${rows.length} students` },
    {
      headers: ["Student", "Class", "Arrived", "Left", "Late", "Manual entries"],
      rows: rows.map((r) => [r.full_name, r.class_label ?? "", timeText(r.first_in), timeText(r.last_out), r.is_late ? "Late" : "", r.manual ? String(r.manual) : ""]),
    },
  );
  return new Response(Buffer.from(file), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="${subdomain}-${key}-${today}.xlsx"`,
      "Cache-Control": "no-store, private",
    },
  });
}
