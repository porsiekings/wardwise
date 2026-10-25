// The six roles inside each school (PRD section 4, DECISIONS v1.2 item 5).
// The database decides who may do what; these copies only shape the screens.

export const ROLES = ["proprietor", "school_admin", "teacher", "gate_officer", "parent", "student"] as const;
export type Role = (typeof ROLES)[number];

export const roleLabel: Record<Role, string> = {
  proprietor: "Proprietor",
  school_admin: "School admin",
  teacher: "Teacher",
  gate_officer: "Gate officer",
  parent: "Parent",
  student: "Student",
};

/** What each role will do in Wardwise (PRD section 4). */
export const roleDescription: Record<Role, string> = {
  proprietor: "You oversee the school, its reports and who has access.",
  school_admin: "You look after students, classes, staff and reports for the school.",
  teacher: "You'll take class attendance, see class lists and keep parents informed.",
  gate_officer: "You'll scan ID cards at the gate as students arrive and leave.",
  parent: "You'll see when your child arrives and leaves, and how they are doing.",
  student: "You'll see your timetable, attendance and results.",
};

/** Same rule as the database's can_manage_role(). */
export function manageableRoles(actor: Role): Role[] {
  if (actor === "proprietor") return ["school_admin", "teacher", "gate_officer", "parent", "student"];
  if (actor === "school_admin") return ["teacher", "gate_officer", "parent", "student"];
  return [];
}

/** Parents and students get their login from their record, never from "Add a person". */
export const isFamilyRole = (role: Role) => role === "parent" || role === "student";

/** The staff roles an actor may give on the People pages. */
export const staffRolesFor = (actor: Role) => manageableRoles(actor).filter((r) => !isFamilyRole(r));

export const isPeopleManager = (role: Role) => role === "proprietor" || role === "school_admin";
