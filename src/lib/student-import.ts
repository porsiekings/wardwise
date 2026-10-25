// Spreadsheet import (FR-3.4): turns the rows of an Excel or CSV file into plain rows for
// the database's students_import(), which checks every rule and saves all or nothing.
// This file only finds the columns and tidies cell formats (dates, F/M); it decides nothing.

/** The template's columns, in order. Parent 2 is optional. */
export const TEMPLATE_COLUMNS = [
  "Admission number",
  "Full name",
  "Class",
  "Gender (F or M)",
  "Date of birth",
  "Admission date",
  "Parent 1 name",
  "Parent 1 relationship",
  "Parent 1 phone",
  "Parent 1 email",
  "Parent 2 name",
  "Parent 2 relationship",
  "Parent 2 phone",
  "Parent 2 email",
] as const;

export const TEMPLATE_EXAMPLE = [
  "SAM/0001",
  "Tolu Bello",
  "JSS 1A",
  "F",
  "02/03/2014",
  "07/09/2026",
  "Funke Bello",
  "Mother",
  "0800 000 0001",
  "",
  "",
  "",
  "",
  "",
];

export type ImportRow = {
  row: number;
  admission_no: string;
  full_name: string;
  class: string;
  gender: string;
  date_of_birth: string;
  admission_date: string;
  p1_name: string;
  p1_relationship: string;
  p1_phone: string;
  p1_email: string;
  p2_name: string;
  p2_relationship: string;
  p2_phone: string;
  p2_email: string;
};

type Key = Exclude<keyof ImportRow, "row">;

// Headings schools commonly use, written without spaces or punctuation.
const HEADINGS: Record<Key, string[]> = {
  admission_no: ["admissionnumber", "admissionno", "admno", "admissionnum", "regno", "studentid"],
  full_name: ["fullname", "name", "studentname", "studentsname", "studentfullname"],
  class: ["class", "classarm", "form"],
  gender: ["genderform", "gender", "sex"],
  date_of_birth: ["dateofbirth", "dob", "birthday", "birthdate"],
  admission_date: ["admissiondate", "dateofadmission", "admitted"],
  p1_name: ["parent1name", "parentname", "guardianname", "parentguardianname"],
  p1_relationship: ["parent1relationship", "relationship", "parentrelationship"],
  p1_phone: ["parent1phone", "parentphone", "phone", "phonenumber", "guardianphone", "parentphonenumber"],
  p1_email: ["parent1email", "parentemail", "email"],
  p2_name: ["parent2name"],
  p2_relationship: ["parent2relationship"],
  p2_phone: ["parent2phone"],
  p2_email: ["parent2email"],
};

const squash = (v: unknown) => String(v ?? "").toLowerCase().replace(/[^a-z0-9]/g, "");

export type Cell = string | number | boolean | Date | null | undefined;

/** Turns sheet rows (heading row first, anywhere in the first 10 rows) into import rows. */
export function rowsFromSheet(sheet: Cell[][]): { rows: ImportRow[]; problem?: string } {
  const headerIndex = sheet.slice(0, 10).findIndex((r) => r.some((c) => HEADINGS.admission_no.includes(squash(c))));
  if (headerIndex < 0) {
    return {
      rows: [],
      problem: 'The file needs a heading row with "Admission number". Start from the Wardwise template.',
    };
  }
  const header = sheet[headerIndex].map(squash);
  const columns = {} as Record<Key, number>;
  for (const key of Object.keys(HEADINGS) as Key[]) {
    columns[key] = header.findIndex((h) => HEADINGS[key].includes(h));
  }
  const missing = (["full_name", "class", "p1_phone"] as Key[]).filter((k) => columns[k] < 0);
  if (missing.length) {
    const names: Partial<Record<Key, string>> = { full_name: "Full name", class: "Class", p1_phone: "Parent 1 phone" };
    return { rows: [], problem: `The file is missing these columns: ${missing.map((k) => names[k]).join(", ")}.` };
  }

  const rows: ImportRow[] = [];
  sheet.slice(headerIndex + 1).forEach((cells, i) => {
    const get = (k: Key) => (columns[k] < 0 ? null : cells[columns[k]]);
    if ((Object.keys(HEADINGS) as Key[]).every((k) => text(get(k)) === "")) return; // blank row
    rows.push({
      row: headerIndex + i + 2, // the row number the school sees in Excel
      admission_no: text(get("admission_no")),
      full_name: text(get("full_name")).replace(/\s+/g, " "),
      class: text(get("class")),
      gender: gender(get("gender")),
      date_of_birth: date(get("date_of_birth")),
      admission_date: date(get("admission_date")),
      p1_name: text(get("p1_name")),
      p1_relationship: text(get("p1_relationship")),
      p1_phone: phone(get("p1_phone")),
      p1_email: text(get("p1_email")),
      p2_name: text(get("p2_name")),
      p2_relationship: text(get("p2_relationship")),
      p2_phone: phone(get("p2_phone")),
      p2_email: text(get("p2_email")),
    });
  });
  return { rows };
}

function text(v: Cell): string {
  if (v === null || v === undefined) return "";
  if (v instanceof Date) return isoDate(v);
  return String(v).trim();
}

/** F, Female, Girl -> female; M, Male, Boy -> male. Anything else goes on, for the database to report. */
export function gender(v: Cell): string {
  const s = squash(v);
  if (s === "") return "";
  if (["f", "female", "girl"].includes(s)) return "female";
  if (["m", "male", "boy"].includes(s)) return "male";
  return String(v);
}

/** Excel drops the leading 0 from phone numbers saved as numbers: 8031234567. The database adds it back. */
function phone(v: Cell): string {
  return typeof v === "number" ? String(Math.round(v)) : text(v);
}

const isoDate = (d: Date) =>
  `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}-${String(d.getUTCDate()).padStart(2, "0")}`;

/**
 * Dates as Nigerian schools write them (day first): 02/03/2014, 2/3/2014, 02-03-2014,
 * or 2014-03-02, or a real Excel date. Anything else goes on unchanged, so the database
 * reports "isn't a date" with the row number.
 */
export function date(v: Cell): string {
  if (v === null || v === undefined || v === "") return "";
  if (v instanceof Date) return isoDate(v);
  if (typeof v === "number" && v > 20000 && v < 80000) {
    // An Excel date serial number (days since 30 December 1899).
    return isoDate(new Date(Date.UTC(1899, 11, 30) + v * 86400000));
  }
  const s = String(v).trim();
  let m = s.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/);
  if (m) return valid(Number(m[3]), Number(m[2]), Number(m[1])) ?? s;
  m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  if (m) return valid(Number(m[1]), Number(m[2]), Number(m[3])) ?? s;
  return s;
}

function valid(y: number, m: number, d: number) {
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d ? isoDate(dt) : null;
}

/** A small CSV reader: commas or semicolons, quoted cells with commas, quotes and line breaks. */
export function parseCsv(input: string): string[][] {
  const textIn = input.replace(/^﻿/, "");
  const firstLine = textIn.split(/\r?\n/, 1)[0] ?? "";
  const sep = (firstLine.match(/;/g)?.length ?? 0) > (firstLine.match(/,/g)?.length ?? 0) ? ";" : ",";
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  for (let i = 0; i < textIn.length; i++) {
    const ch = textIn[i];
    if (quoted) {
      if (ch === '"' && textIn[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') quoted = false;
      else cell += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === sep) {
      row.push(cell);
      cell = "";
    } else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && textIn[i + 1] === "\n") i++;
      row.push(cell);
      rows.push(row);
      row = [];
      cell = "";
    } else cell += ch;
  }
  if (cell !== "" || row.length) {
    row.push(cell);
    rows.push(row);
  }
  return rows;
}

export type ImportProblem = { row: number; message: string };

/** The list of problems as a CSV file the school can open in Excel next to their sheet. */
export function problemsToCsv(problems: ImportProblem[]): string {
  const quote = (s: string) => `"${s.replace(/"/g, '""')}"`;
  return ["Row,Problem", ...problems.map((p) => `${p.row || ""},${quote(p.message)}`)].join("\r\n");
}
