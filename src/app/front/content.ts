// The words on Wardwise's own front page (Stage 10b), kept as plain data so they are easy to
// change. Honesty rule (DECISIONS, Stage 10b): "now" only for what the demo can show today;
// "soon" only for what the PRD plans in a later phase.

import { addressFor, siteAddresses } from "@/lib/hosts";

export type Status = "now" | "soon";

export const STATUS_LABEL: Record<Status, string> = { now: "Available now", soon: "Coming soon" };

/** A school day in Wardwise, in time order, written like entries in a register. */
export const SCHOOL_DAY: { time: string; title: string; detail: string; status: Status }[] = [
  {
    time: "7:30",
    title: "The gate opens",
    detail: "Card scanned. Parent told on WhatsApp.",
    status: "now",
  },
  {
    time: "7:46",
    title: "Late is marked by itself",
    detail: "No register to fill in by hand.",
    status: "now",
  },
  {
    time: "11:00",
    title: "Absent? Parents know",
    detail: "One alert to each parent. The office sees the list.",
    status: "now",
  },
  {
    time: "Morning",
    title: "The proprietor sees the whole school",
    detail: "Who is in, late, absent or gone home, live.",
    status: "now",
  },
  {
    time: "Lessons",
    title: "Class attendance and the timetable",
    detail: "Marked from the teacher's phone.",
    status: "soon",
  },
  {
    time: "Midday",
    title: "Parent-teacher chats",
    detail: "A parent writes to the class teacher, from any phone.",
    status: "now",
  },
  {
    time: "Afternoon",
    title: "Results and report cards",
    detail: "Scores entered once. Parents see the report card.",
    status: "now",
  },
  {
    time: "Any time",
    title: "Fees and receipts",
    detail: "Bills, payments, receipts and who still owes.",
    status: "soon",
  },
  {
    time: "4:00",
    title: "Home time",
    detail: "Scanned out at the gate. Early leavers flagged.",
    status: "now",
  },
  {
    time: "End of term",
    title: "Reports, ready to print",
    detail: "Attendance as Excel or PDF, in a click.",
    status: "now",
  },
];

/** What a school runs with Wardwise, grouped the way a proprietor thinks about it. */
export const AREAS: { title: string; items: string; status: Status }[] = [
  {
    title: "Safety",
    items: "Gate scans, QR ID cards, late and absence alerts.",
    status: "now",
  },
  {
    title: "Students",
    items: "Every student, parent and class, from your Excel register.",
    status: "now",
  },
  {
    title: "Website",
    items: "Pages your office edits: about, admissions, news.",
    status: "now",
  },
  {
    title: "Oversight",
    items: "Live dashboard, reports, and a record of who viewed what.",
    status: "now",
  },
  {
    title: "Communication",
    items: "Arrival and absence alerts, and parent-teacher chats.",
    status: "now",
  },
  {
    title: "Academics",
    items: "Scores, results and report cards. Timetable and homework to come.",
    status: "now",
  },
  {
    title: "Fees",
    items: "Bills, online payment, receipts and debtors.",
    status: "soon",
  },
];

/** Everyone in the school signs in to their own Wardwise. */
export const ROLES: { who: string; what: string; initials: string }[] = [
  { who: "Proprietor", what: "The whole school at a glance, live, from any phone.", initials: "P" },
  { who: "School admin", what: "Students, cards, classes, results and reports.", initials: "A" },
  { who: "Teacher", what: "Their class, scores and chats with parents.", initials: "T" },
  { who: "Gate officer", what: "Scan, see the face, done. Two seconds a child.", initials: "G" },
  { who: "Parent", what: "Arrival alerts, attendance, results and the class teacher.", initials: "Pa" },
  { who: "Student", what: "Their own results and report cards.", initials: "S" },
];

export const MADE_FOR = [
  { title: "JSS 1 to SS 3", detail: "Classes, arms and terms as you run them." },
  { title: "Cheap phones, slow data", detail: "Made for low-cost Android phones." },
  { title: "WhatsApp first", detail: "SMS when WhatsApp can't get through." },
  { title: "Cards printed at school", detail: "A PDF for any printer." },
];

export const KEPT_SAFE = [
  "Each school's records are private to that school.",
  "Proprietors and admins sign in with a code from their phone.",
  "Every look at a child's record is logged.",
  "Built to follow the Nigeria Data Protection Act 2023.",
];

export const WHATSAPP_GREETING = "Hello, I'd like to know more about Wardwise for my school.";

/** The owner's WhatsApp chat link with a ready greeting, or nothing when no number is set. */
export function whatsappLink(number: string | undefined) {
  const digits = (number ?? "").replace(/\D/g, "");
  if (!/^234\d{10}$/.test(digits)) return undefined;
  return `https://wa.me/${digits}?text=${encodeURIComponent(WHATSAPP_GREETING)}`;
}

/** The demo school's website: WARDWISE_DEMO_URL, Samdeb's own address, or Samdeb at the first web address. */
export function demoSchoolUrl(
  demoUrl: string | undefined,
  rootDomains: string | undefined,
  addresses?: string,
) {
  if (demoUrl) return demoUrl;
  const named = addressFor("samdeb", siteAddresses(addresses));
  if (named) return `https://${named}`;
  const root = (rootDomains ?? "localhost").split(",")[0].trim() || "localhost";
  return root === "localhost" ? "http://samdeb.localhost:3002" : `https://samdeb.${root}`;
}
