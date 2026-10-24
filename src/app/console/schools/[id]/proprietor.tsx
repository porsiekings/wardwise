import { cardClass } from "@/components/ui";
import { formatPhone } from "@/lib/login-id";
import { ownerClient } from "../../owner";
import { ProprietorForm } from "./proprietor-form";

type Proprietor = {
  user_id: string;
  full_name: string;
  email: string | null;
  phone: string | null;
  must_change_password: boolean;
};

// Looking at a school's people is logged in that school's own audit log (DECISIONS v1.2 item 4).
export async function ProprietorSection({ schoolId, schoolName }: { schoolId: string; schoolName: string }) {
  const supabase = await ownerClient();
  const { data, error } = await supabase.rpc("console_get_proprietor", { p_school_id: schoolId });
  const current = (data as Proprietor[] | null)?.[0];

  return (
    <section className={`${cardClass} mt-8`}>
      <h2 className="text-heading font-bold">Proprietor</h2>
      {error ? (
        <p role="alert" className="mt-2 text-body text-danger-ink">
          The proprietor could not be loaded. Refresh the page to try again.
        </p>
      ) : current ? (
        <p className="mt-2 text-body">
          <strong>{current.full_name}</strong>
          <span className="block text-ink-muted [overflow-wrap:anywhere]">
            {current.email ?? (current.phone ? formatPhone(current.phone) : "")}
            {current.must_change_password && " · not signed in yet"}
          </span>
        </p>
      ) : (
        <p className="mt-2 text-body text-ink-muted">
          {schoolName} has no proprietor yet. Set one so the school can sign in and add its staff.
        </p>
      )}
      <p className="mt-2 text-caption text-ink-muted">
        Viewing or changing this is recorded in the school&apos;s own audit log.
      </p>
      <ProprietorForm schoolId={schoolId} replacing={!!current} />
    </section>
  );
}
