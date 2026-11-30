// Each audit log entry as a plain-English sentence, and the kind of action it was
// (for the coloured markers on the audit log and the home page's recent activity).
import { roleLabel, type Role } from "@/lib/roles";
import { statusLabel, type StudentStatus } from "@/lib/students";

const CARD_DESIGN_NAMES: Record<string, string> = { classic: "Classic band", portrait: "Portrait", crest: "Crest", stripes: "House stripes" };

export type Entry = {
  id: number;
  at: string;
  actor_name: string | null;
  by_platform_owner: boolean;
  action: string;
  target_name: string | null;
  details: {
    role?: Role;
    from?: string;
    to?: string;
    page?: string;
    title?: string;
    caption?: string;
    guardian?: string;
    relationship?: string;
    file?: string;
    students?: number;
    new_guardians?: number;
    count?: number;
    reason?: string;
    kind?: string;
    note?: string;
    gate?: string;
    budget?: number | null;
    day?: string;
    on?: boolean;
    at?: string;
    start?: string;
    late?: string;
    close?: string;
    close_friday?: string;
    label?: string;
    subject?: string;
    was?: string;
    classes?: string;
    term?: string;
    ca?: number;
    exam?: number;
    design?: string;
  };
};

const TEMPLATE_NAME: Record<string, string> = {
  check_in: "arrived",
  check_in_late: "arrived late",
  check_out: "left school",
  check_out_early: "left early",
  absence: "absence alert",
};
const MANUAL_REASON: Record<string, string> = { forgot_card: "forgot card", damaged_card: "damaged card", other: "other" };
/** "08:15:00" -> "8:15". */
const hm = (t?: string) => (t ? t.slice(0, 5).replace(/^0/, "") : "?");

/** "an Android phone", "a Mac", "an iPhone". */
const aPhone = (label: unknown) =>
  typeof label === "string" && label ? `${/^[AEIOUaeiou]/.test(label) ? "an" : "a"} ${label}` : "a phone";

/** Each log entry as a plain-English sentence. */
export function describe(e: Entry): string {
  const who = e.actor_name ?? "Someone";
  const them = e.target_name ?? "an account";
  switch (e.action) {
    case "signed_in":
      return `${who} signed in`;
    case "password_changed":
      return `${who} chose a new password`;
    case "account_added":
      return `${who} added ${them}${e.details.role ? ` as ${roleLabel[e.details.role]}` : ""}`;
    case "role_changed":
      return `${who} changed ${them}'s role${e.details.from && e.details.to ? ` from ${roleLabel[e.details.from as Role]} to ${roleLabel[e.details.to as Role]}` : ""}`;
    case "account_disabled":
      return `${who} switched off ${them}'s account`;
    case "account_enabled":
      return `${who} switched ${them}'s account back on`;
    // Stage 10c-3: staff photos.
    case "staff_photo_added":
      return e.actor_name && e.actor_name === e.target_name ? `${who} added their photo` : `${who} added ${them}'s photo`;
    case "staff_photo_changed":
      return e.actor_name && e.actor_name === e.target_name ? `${who} changed their photo` : `${who} changed ${them}'s photo`;
    case "staff_photo_removed":
      return e.actor_name && e.actor_name === e.target_name ? `${who} removed their photo` : `${who} removed ${them}'s photo`;
    // Step 6: staff profiles. Looking at someone's certificates is always written down.
    // Step 8: results.
    case "results_published":
      return `${who} published the ${e.details.term ?? ""} term result${e.details.count === 1 ? "" : "s"} for ${e.details.classes ?? "classes"}`.replace("the  term", "the term");
    case "score_corrected":
      return `${who} corrected ${them}'s ${e.details.subject ?? ""} score after the result was published`.replace("'s  score", "'s score");
    // Step 10: the school's ID card design.
    case "card_design_changed":
      return `${who} changed the ID card design to ${CARD_DESIGN_NAMES[String(e.details.design)] ?? "a new design"}`;
    case "grading_changed":
      return `${who} changed the grading (CA ${e.details.ca ?? "?"}, exam ${e.details.exam ?? "?"})`;
    // Step 7: the school read a chat between a family and a staff member (always written down).
    case "chat_viewed":
      return `${who} read the chat between ${e.details.guardian ?? "a parent"} and ${them}`;
    case "subjects_started":
      return `${who} added the usual subjects (${e.details.count ?? "several"})`;
    case "subject_added":
      return `${who} added the subject ${e.details.subject ?? ""}`.trim();
    case "subject_renamed":
      return `${who} renamed the subject ${e.details.was ?? ""} to ${e.details.subject ?? ""}`;
    case "subject_removed":
      return `${who} removed the subject ${e.details.subject ?? ""}`.trim();
    case "teaching_set":
      return `${who} gave ${them} ${e.details.subject ?? "a subject"}${e.details.classes ? ` in ${e.details.classes}` : ""}`;
    case "teaching_removed":
      return `${who} took ${e.details.subject ?? "a subject"} away from ${them}`;
    case "staff_record_added":
      return `${who} added a certificate for ${them}${e.details.title ? `: ${e.details.title}` : ""}`;
    case "staff_records_viewed":
      return `${who} looked at ${them}'s certificates`;
    case "staff_record_opened":
      return `${who} opened ${them}'s certificate${e.details.title ? ` "${e.details.title}"` : ""}`;
    case "staff_record_removed":
      return `${who} removed a certificate of ${them}${e.details.title ? `: ${e.details.title}` : ""}`;
    case "staff_records_deleted":
      return `${who} deleted all ${e.details.count ?? ""} certificates of ${them}, who has left`.replace("all  ", "all ");
    // Stage 10c-4: a parent's gate alerts on a phone.
    case "push_device_added":
      return `${who} turned on gate alerts on ${aPhone(e.details.label)}`;
    case "push_device_removed":
      return `${who} turned off gate alerts on ${aPhone(e.details.label)}`;
    case "temporary_password_set":
      return `${who} made a temporary password for ${them}`;
    case "proprietor_set":
      return `${who} made ${them} the proprietor`;
    case "proprietor_replaced":
      return `${who} replaced ${them} as proprietor`;
    case "owner_viewed_proprietor":
      return `${who} looked at the proprietor's details`;
    case "website_details_updated":
      return `${who} changed the website's details or homepage`;
    case "website_page_updated":
      return `${who} changed the ${e.details.page === "admissions" ? "Admissions" : "About"} page`;
    case "news_created":
      return `${who} started a news post: ${e.details.title ?? ""}`;
    case "news_updated":
      return `${who} edited a news post: ${e.details.title ?? ""}`;
    case "news_published":
      return `${who} published news: ${e.details.title ?? ""}`;
    case "news_unpublished":
      return `${who} unpublished news: ${e.details.title ?? ""}`;
    case "news_deleted":
      return `${who} deleted a news post: ${e.details.title ?? ""}`;
    case "gallery_photo_added":
      return `${who} added a gallery photo: ${e.details.caption ?? ""}`;
    case "gallery_photo_removed":
      return `${who} removed a gallery photo: ${e.details.caption ?? ""}`;
    case "logo_updated":
      return `${who} changed the school logo`;
    case "logo_removed":
      return `${who} removed the school logo`;
    case "photo_uploaded":
      return `${who} uploaded a photo, confirming permission to publish it`;
    // Stage 4: students, parents and classes.
    case "student_viewed":
      return `${who} viewed ${them}'s record`;
    case "guardian_viewed":
      return `${who} viewed the record of ${them} (parent)`;
    case "student_added":
      return `${who} added the student ${them}`;
    case "student_updated":
      return `${who} edited ${them}'s details`;
    case "student_status_changed":
      return `${who} changed ${them}'s status${e.details.to ? ` to ${statusLabel[e.details.to as StudentStatus] ?? e.details.to}` : ""}`;
    // Step 9: children's photos sent by parents.
    case "photo_requested":
      return `${who} sent a photo of ${them} for the school to check`;
    case "photo_approved":
      return `${who} approved the photo of ${them} sent by their parent`;
    case "photo_rejected":
      return `${who} turned down a photo of ${them}${e.details.reason ? ` (${e.details.reason})` : ""}`;
    case "student_photo_changed":
      return `${who} changed ${them}'s photo`;
    case "guardian_added":
      return `${who} added the parent ${them}`;
    case "guardian_updated":
      return `${who} edited the details of ${them} (parent)`;
    case "guardian_consent_recorded":
      return `${who} recorded consent from ${them} (parent)`;
    case "guardian_linked":
      return `${who} linked ${e.details.guardian ?? "a parent"} to ${them}${e.details.relationship ? ` as ${e.details.relationship}` : ""}`;
    case "guardian_unlinked":
      return `${who} removed ${e.details.guardian ?? "a parent"} from ${them}`;
    case "guardian_link_updated":
      return `${who} changed ${them}'s main contact`;
    case "students_imported":
      return `${who} imported ${e.details.students ?? 0} students and ${e.details.new_guardians ?? 0} new parents from ${e.details.file ?? "a spreadsheet"}`;
    case "class_added":
      return `${who} added the class ${them}`;
    case "class_updated":
      return `${who} changed the class ${them}`;
    case "class_removed":
      return `${who} removed the class ${them}`;
    case "school_year_added":
      return `${who} set up the school year ${them}`;
    case "school_year_updated":
      return `${who} changed the school year ${them}`;
    // Stage 5: ID cards.
    case "cards_issued":
      return `${who} made ${e.details.count ?? 0} ID cards`;
    case "card_issued":
      return `${who} made an ID card for ${them}`;
    case "card_reissued":
      return `${who} blocked ${them}'s ID card${e.details.reason ? ` (${e.details.reason})` : ""} and made a new one`;
    case "cards_printed":
      return `${who} printed ${e.details.count === 1 ? "1 ID card" : `${e.details.count ?? 0} ID cards`} for ${them}`;
    // Stage 6: the gate.
    case "gate_manual":
      return `${who} ${e.details.kind === "out" ? "checked out" : "checked in"} ${them} by hand (${MANUAL_REASON[e.details.reason ?? ""] ?? "no reason"}${e.details.note ? `: ${e.details.note}` : ""})`;
    case "gate_reentry":
      return `${who} let ${them} back in after leaving`;
    case "gate_corrected":
      return `${who} cancelled a wrong gate entry for ${them}${e.details.reason ? ` (${e.details.reason})` : ""}`;
    case "early_dismissal":
      return `${who} cleared ${them} to leave early today${e.details.reason ? ` (${e.details.reason})` : ""}`;
    case "day_pass_issued":
      return `${who} printed a day pass for ${them}`;
    case "school_times_changed":
      return `${who} set the school day: start ${hm(e.details.start)}, late after ${hm(e.details.late)}, close ${hm(e.details.close)}${e.details.close_friday ? ` (Friday ${hm(e.details.close_friday)})` : ""}`;
    // Stage 7: parent messages (practice mode).
    case "absence_alerts_sent":
      return `${who} sent absence alerts for ${e.details.count === 1 ? "1 student" : `${e.details.count ?? 0} students`}`;
    case "message_template_changed":
      return `${who} changed the wording of the "${TEMPLATE_NAME[e.details.kind ?? ""] ?? "parent"}" message`;
    case "message_budget_changed":
      return `${who} ${e.details.budget ? `set the monthly message limit to ${e.details.budget}` : "removed the monthly message limit"}`;
    case "password_reset_by_sms":
      return `${who} chose a new password with a code sent by text message`;
    // Stage 8: attendance and the school calendar.
    case "non_school_day_set":
      return `${who} marked ${e.details.day ?? "a day"} as a day without school: ${them}`;
    case "non_school_day_removed":
      return `${who} made ${e.details.day ?? "a day"} a school day again (was ${them})`;
    case "absence_excused":
      return `${who} excused ${them}'s absence${e.details.count && e.details.count > 1 ? ` for ${e.details.count} days` : ""}${e.details.reason ? ` (${e.details.reason})` : ""}`;
    case "absence_excuse_removed":
      return `${who} removed an excused absence for ${them}`;
    case "attendance_report":
      return `${who} downloaded a report: ${them}${e.details.from ? ` (${e.details.from} to ${e.details.to})` : ""}`;
    // Stage 9: exports.
    case "school_name_changed":
      return `${who} changed the school's name${e.details.from ? ` from ${e.details.from}` : ""} to ${them}`;
    case "students_exported":
      return `${who} downloaded the student list (${e.details.count === 1 ? "1 student" : `${e.details.count ?? 0} students`})`;
    // Stage 10: two-step sign-in.
    case "two_step_set_up":
      return `${who} set up two-step sign-in`;
    case "two_step_backup_used":
      return `${who} used a backup code (lost phone)`;
    case "two_step_backup_wrong":
      return `${who} typed a wrong backup code`;
    case "two_step_reset":
      return `${who} reset ${them}'s two-step sign-in`;
    case "absence_auto_changed":
      return `${who} ${e.details.on ? `switched on automatic absence alerts at ${hm(e.details.at)}` : "switched off automatic absence alerts"}`;
    default:
      return `${who}: ${e.action.replaceAll("_", " ")}`;
  }
}


export type EntryKind = "account" | "student" | "card" | "gate" | "message" | "website" | "owner";

/** Which family an action belongs to, for its colour and icon. */
export function kindOf(action: string): EntryKind {
  if (action.startsWith("owner_") || action.startsWith("proprietor_")) return "owner";
  if (action.startsWith("card")) return "card";
  if (/^(gate|early_dismissal|day_pass|school_times)/.test(action)) return "gate";
  if (/^(absence_alerts|absence_auto|message_)/.test(action)) return "message";
  if (/^(non_school_day|absence_excuse|attendance_report)/.test(action)) return "gate";
  if (action === "students_exported") return "student";
  if (/^(website|news|gallery|logo|photo_uploaded)/.test(action)) return "website";
  if (/^(student|guardian|class|school_year|students_imported)/.test(action)) return "student";
  return "account";
}

export const ENTRY_COLUMNS = "id, at, actor_name, by_platform_owner, action, target_name, details";
