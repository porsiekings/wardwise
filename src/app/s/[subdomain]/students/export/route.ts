import { attendanceXlsx } from "@/lib/attendance-export";
import { getPublicSchool } from "@/lib/schools";
import { createSessionClient } from "@/lib/supabase/server";

// GET /students/export?class=<id>&status=active|graduated|withdrawn|transferred|all
// The student list as Excel (FR-14.3), with each student's main parent and consent.
// students_export() lets only the proprietor and admins through and logs every download.

const STATUSES = ["active", "graduated", "withdrawn", "transferred"];
type Row = {
  admission_no: string;
  full_name: string;
  class_label: string | null;
  status: string;
  gender: string | null;
  date_of_birth: string | null;
  parent_name: string | null;
  parent_phone: string | null;
  relationship: string | null;
  consent: string | null;
  other_parents: number;
};

export async function GET(request: Request, ctx: RouteContext<"/s/[subdomain]/students/export">) {
  const { subdomain } = await ctx.params;
  const params = new URL(request.url).searchParams;
  const classId = /^[0-9a-f-]{36}$/.test(params.get("class") ?? "") ? params.get("class") : null;
  const status = params.get("status") === "all" ? null : STATUSES.includes(params.get("status") ?? "") ? params.get("status") : "active";
  const school = await getPublicSchool(subdomain);
  if (!school) return new Response("School not found.", { status: 404 });

  const supabase = await createSessionClient();
  const { data: me } = await supabase.rpc("member_me", { p_subdomain: subdomain });
  if (!(me as unknown[] | null)?.length) return new Response(null, { status: 303, headers: { Location: "/sign-in" } });

  const { data, error } = await supabase.rpc("students_export", { p_class_id: classId, p_status: status });
  if (error) {
    return error.code === "42501"
      ? new Response("Only the proprietor or a school admin can download the student list.", { status: 403 })
      : new Response("The list couldn't be made. Try again.", { status: 500 });
  }
  const rows = (data as Row[] | null) ?? [];
  const label = status ? `${status === "active" ? "Students at school" : `Students (${status})`}` : "All students";
  const file = await attendanceXlsx(
    { school: school.name, brand: school.brand_color, title: label, range: `${rows.length} students`, note: `Downloaded ${new Date().toLocaleDateString("en-GB", { timeZone: "Africa/Lagos" })}` },
    {
      headers: ["Student", "Admission no.", "Class", "Status", "Gender", "Date of birth", "Main parent", "Phone", "Relationship", "Consent", "Other parents"],
      rows: rows.map((r) => [
        r.full_name,
        r.admission_no,
        r.class_label ?? "",
        r.status,
        r.gender ?? "",
        r.date_of_birth ?? "",
        r.parent_name ?? "",
        r.parent_phone ?? "",
        r.relationship ?? "",
        r.consent ?? "",
        r.other_parents ? String(r.other_parents) : "",
      ]),
    },
  );
  return new Response(Buffer.from(file), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="${subdomain}-students.xlsx"`,
      "Cache-Control": "no-store, private",
    },
  });
}
