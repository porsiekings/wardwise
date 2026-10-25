import { describe, expect, it } from "vitest";
import { date, gender, parseCsv, problemsToCsv, rowsFromSheet, TEMPLATE_COLUMNS, TEMPLATE_EXAMPLE } from "./student-import";

describe("rowsFromSheet", () => {
  it("reads the Wardwise template, with real spreadsheet row numbers", () => {
    const { rows, problem } = rowsFromSheet([[...TEMPLATE_COLUMNS], [...TEMPLATE_EXAMPLE]]);
    expect(problem).toBeUndefined();
    expect(rows).toEqual([
      {
        row: 2,
        admission_no: "SAM/0001",
        full_name: "Tolu Bello",
        class: "JSS 1A",
        gender: "female",
        date_of_birth: "2014-03-02",
        admission_date: "2026-09-07",
        p1_name: "Funke Bello",
        p1_relationship: "Mother",
        p1_phone: "0800 000 0001",
        p1_email: "",
        p2_name: "",
        p2_relationship: "",
        p2_phone: "",
        p2_email: "",
      },
    ]);
  });

  it("finds a school's own headings below a title, in any order, and skips blank rows", () => {
    const { rows } = rowsFromSheet([
      ["Samdeb register 2026"],
      [],
      ["Name", "Adm No", "Class", "Sex", "Parent phone", "Parent name", "Relationship"],
      ["Femi  Bello", "SAM/2", "jss 2b", "Boy", 8000000001, "Funke Bello", "mother"],
      ["", "", "", "", "", "", ""],
    ]);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      row: 4,
      full_name: "Femi Bello",
      admission_no: "SAM/2",
      class: "jss 2b",
      gender: "male",
      p1_phone: "8000000001", // Excel dropped the 0; the database adds it back
      p1_name: "Funke Bello",
    });
  });

  it("explains a file without the needed columns", () => {
    expect(rowsFromSheet([["Pupil", "Form"]]).problem).toMatch(/Admission number/);
    expect(rowsFromSheet([["Admission number", "Full name"]]).problem).toBe(
      "The file is missing these columns: Class, Parent 1 phone.",
    );
  });
});

describe("cell formats", () => {
  it("reads dates the Nigerian way (day first), Excel dates and ISO dates", () => {
    expect(date("02/03/2014")).toBe("2014-03-02");
    expect(date("2/3/2014")).toBe("2014-03-02");
    expect(date("2014-03-02")).toBe("2014-03-02");
    expect(date(new Date(Date.UTC(2014, 2, 2)))).toBe("2014-03-02");
    expect(date(41700)).toBe("2014-03-02");
    expect(date("31/02/2014")).toBe("31/02/2014"); // left for the database to report
    expect(date("")).toBe("");
  });

  it("reads gender as F/M, female/male or girl/boy", () => {
    expect(gender("F")).toBe("female");
    expect(gender("Male")).toBe("male");
    expect(gender("")).toBe("");
    expect(gender("x")).toBe("x");
  });
});

describe("CSV", () => {
  it("reads quoted cells, semicolons and Excel's line endings", () => {
    expect(parseCsv('a,"b, c","say ""hi"""\r\n1,2,3')).toEqual([
      ["a", "b, c", 'say "hi"'],
      ["1", "2", "3"],
    ]);
    expect(parseCsv("x;y\n1;2\n")).toEqual([
      ["x", "y"],
      ["1", "2"],
    ]);
  });

  it("writes the problem list for Excel", () => {
    expect(problemsToCsv([{ row: 14, message: 'Phone "0803" isn\'t right.' }])).toBe(
      'Row,Problem\r\n14,"Phone ""0803"" isn\'t right."',
    );
  });
});
