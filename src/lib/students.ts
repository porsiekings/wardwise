// Classes and students as the screens show them (Stage 4).
// The database checks everything; these are only labels and shapes.

export const LEVELS = [
  { value: "jss1", label: "JSS 1" },
  { value: "jss2", label: "JSS 2" },
  { value: "jss3", label: "JSS 3" },
  { value: "ss1", label: "SS 1" },
  { value: "ss2", label: "SS 2" },
  { value: "ss3", label: "SS 3" },
] as const;
export type Level = (typeof LEVELS)[number]["value"];

export const levelLabel = (level: Level) => LEVELS.find((l) => l.value === level)?.label ?? level;

/** "JSS 1A", "SS 2 Gold": the same as the database's class_label(). */
export const classLabel = (level: Level, arm: string) => levelLabel(level) + (arm.length === 1 ? arm : ` ${arm}`);

export const STATUSES = ["active", "graduated", "withdrawn", "transferred"] as const;
export type StudentStatus = (typeof STATUSES)[number];

export const statusLabel: Record<StudentStatus, string> = {
  active: "At school",
  graduated: "Graduated",
  withdrawn: "Withdrawn",
  transferred: "Transferred",
};

export type ClassRow = {
  id: string;
  level: Level;
  arm: string;
  class_teacher_id: string | null;
  academic_year_id: string;
};

export type SchoolYear = { id: string; name: string; starts_on: string; ends_on: string };

export type Guardian = {
  id: string;
  full_name: string;
  phone: string;
  email: string | null;
  relationship: string;
  is_primary: boolean;
  consent_on: string | null;
  consent_method: string | null;
};

export type StudentRecord = {
  id: string;
  admission_no: string;
  full_name: string;
  class_id: string | null;
  class_label: string | null;
  gender: "female" | "male" | null;
  date_of_birth: string | null;
  admission_date: string | null;
  status: StudentStatus;
  photo_path: string | null;
  login: { user_id: string; status: "active" | "disabled" } | null;
  guardians: Guardian[];
};

export type GuardianRecord = {
  id: string;
  full_name: string;
  phone: string;
  email: string | null;
  address: string | null;
  consent_on: string | null;
  consent_method: string | null;
  notify_arrivals: boolean;
  notify_departures: boolean;
  login: { user_id: string; status: "active" | "disabled" } | null;
  children: {
    id: string;
    full_name: string;
    admission_no: string;
    status: StudentStatus;
    class_label: string | null;
    relationship: string;
    is_primary: boolean;
  }[];
};

/** Up to two letters for the picture circle when there is no photo: "Tolu Bello" -> "TB". */
export function initials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  return ((parts[0]?.[0] ?? "") + (parts.length > 1 ? parts[parts.length - 1][0] : "")).toUpperCase();
}

/** "mother" -> "Mother". */
export const capitalise = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** Ways parents commonly give consent (NDPA); the admin can also type their own. */
export const CONSENT_METHODS = ["Paper form", "Signed admission form", "WhatsApp message", "Email", "In person"];

export const RELATIONSHIPS = ["mother", "father", "guardian", "grandmother", "grandfather", "aunt", "uncle", "sister", "brother"];
