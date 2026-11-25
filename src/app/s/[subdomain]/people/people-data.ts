import "server-only";
import type { Role } from "@/lib/roles";

export type Person = {
  user_id: string;
  full_name: string;
  email: string | null;
  phone: string | null;
  role: Role;
  status: "active" | "disabled";
  must_change_password: boolean;
  created_at: string;
  photo_path: string | null;
};

export const PERSON_COLUMNS = "user_id, full_name, email, phone, role, status, must_change_password, created_at, photo_path";

/** Proprietor first, then admins, then everyone else; alphabetical within each. */
const order: Record<Role, number> = {
  proprietor: 0,
  school_admin: 1,
  teacher: 2,
  gate_officer: 3,
  parent: 4,
  student: 5,
};
export const byRoleThenName = (a: Person, b: Person) =>
  order[a.role] - order[b.role] || a.full_name.localeCompare(b.full_name);
