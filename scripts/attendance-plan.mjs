// Invented past gate scans for the demo (step 11): which days, and who came in and left when.
// Pure functions, so the unit tests can check them (src/lib/demo-attendance.test.ts).

/** "2026-11-30" plus n days. */
export function addDays(day, n) {
  const d = new Date(`${day}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

const weekday = (day) => new Date(`${day}T12:00:00Z`).getUTCDay(); // 0 Sunday ... 6 Saturday

/**
 * The last `count` school days before `today`: Monday to Friday, inside a term, never a
 * holiday, never today or later.
 */
export function pastSchoolDays({ today, count, terms, holidays }) {
  const off = new Set(holidays);
  const inTerm = (day) => terms.some((t) => t.starts_on <= day && day <= t.ends_on);
  const days = [];
  for (let day = addDays(today, -1), tries = 0; days.length < count && tries < 120; day = addDays(day, -1), tries++) {
    const w = weekday(day);
    if (w === 0 || w === 6 || off.has(day) || !inTerm(day)) continue;
    days.push(day);
  }
  return days.reverse();
}

/** The same made-up numbers every run, from a text. */
function seeded(text) {
  let h = 2166136261;
  for (const c of text) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return () => ((h = Math.imul(h ^ (h >>> 15), 2246822507) >>> 0) % 10000) / 10000;
}

const at = (day, minutes) => {
  const hh = String(Math.floor(minutes / 60)).padStart(2, "0");
  const mm = String(minutes % 60).padStart(2, "0");
  return `${day}T${hh}:${mm}:00+01:00`; // Lagos time
};
const clock = (hhmm) => {
  const [h, m] = hhmm.split(":").map(Number);
  return h * 60 + m;
};

/**
 * One school day's gate scans for each student: about 1 in 25 absent, about 1 in 12 late
 * (after `lateAfter`), most leave just after closing and about 1 in 30 leave early.
 * Times are Lagos time. `close` and `closeFriday` are "HH:MM".
 */
export function dayScans({ day, students, lateAfter, close, closeFriday }) {
  const events = [];
  const shut = clock(weekday(day) === 5 && closeFriday ? closeFriday : close);
  const late = clock(lateAfter);
  for (const s of students) {
    const r = seeded(`${s.id}${day}`);
    if (r() < 0.04) continue; // absent
    const isLate = r() < 0.08;
    const inAt = isLate ? late + 1 + Math.floor(r() * 45) : late - 40 + Math.floor(r() * 40);
    const leftEarly = r() < 0.033;
    const outAt = leftEarly ? Math.max(inAt + 120, shut - 60 - Math.floor(r() * 120)) : shut + Math.floor(r() * 35);
    events.push({ student_id: s.id, card_id: s.card_id, kind: "in", at: at(day, inAt), is_late: isLate, left_early: false });
    events.push({ student_id: s.id, card_id: s.card_id, kind: "out", at: at(day, outAt), is_late: false, left_early: leftEarly });
  }
  return events;
}
