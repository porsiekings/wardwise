/** Dates and times as people in Lagos read them, for example "24 Oct 2026, 9:05 am". */
export const lagosTime = new Intl.DateTimeFormat("en-NG", {
  timeZone: "Africa/Lagos",
  dateStyle: "medium",
  timeStyle: "short",
});
