import { describe, expect, test } from "vitest";
import { formatPhone, normalisePhone, parseLoginId, phoneSignInEmail } from "./login-id";
import { checkPassword, temporaryPassword } from "./passwords";
import { manageableRoles, roleLabel, ROLES, staffRolesFor } from "./roles";

describe("phone numbers and email addresses", () => {
  test.each([
    ["0800 000 0001", "+2348000000001"],
    ["08031234567", "+2348031234567"],
    ["+234 803 123 4567", "+2348031234567"],
    ["2348031234567", "+2348031234567"],
    ["0803-123-4567", "+2348031234567"],
  ])("%s becomes %s", (input, expected) => {
    expect(normalisePhone(input)).toBe(expected);
  });

  test.each(["0803123456", "080312345678", "+44 7700 900123", "hello", ""])("%s is not a Nigerian phone number", (v) => {
    expect(normalisePhone(v)).toBeNull();
  });

  test("an email address signs in as itself, in lowercase", () => {
    expect(parseLoginId(" Teacher@Samdeb.wardwise.test ")).toEqual({
      kind: "email",
      email: "teacher@samdeb.wardwise.test",
    });
  });

  test("a phone number signs in through a private name that can never receive email", () => {
    expect(parseLoginId("0800 000 0001")).toEqual({
      kind: "phone",
      phone: "+2348000000001",
      signInEmail: "2348000000001@phone.wardwise.invalid",
    });
    expect(phoneSignInEmail("+2348000000001").endsWith(".invalid")).toBe(true);
  });

  test("anything else is refused", () => {
    expect(parseLoginId("not an email")).toBeNull();
  });

  test("phone numbers are shown the Nigerian way", () => {
    expect(formatPhone("+2348031234567")).toBe("0803 123 4567");
  });
});

describe("passwords", () => {
  test.each([
    ["short1", "at least 10"],
    ["onlyletterslong", "letters and numbers"],
    ["1234567890123", "letters and numbers"],
  ])("%s is refused (%s)", (pw, reason) => {
    expect(checkPassword(pw)).toMatch(reason);
  });

  test("a long password with letters and numbers is accepted", () => {
    expect(checkPassword("lagos2026school")).toBeNull();
  });

  test("temporary passwords always pass the rules and are easy to read out", () => {
    const seen = new Set<string>();
    for (let i = 0; i < 200; i++) {
      const pw = temporaryPassword();
      expect(checkPassword(pw)).toBeNull();
      expect(pw).toMatch(/^[a-z2-9]{4}-[a-z2-9]{4}-[a-z2-9]{4}$/);
      expect(pw).not.toMatch(/[01oil]/);
      seen.add(pw);
    }
    expect(seen.size).toBe(200);
  });
});

describe("roles", () => {
  test("all six PRD roles have plain names", () => {
    expect(ROLES.map((r) => roleLabel[r])).toEqual([
      "Proprietor",
      "School admin",
      "Teacher",
      "Gate officer",
      "Parent",
      "Student",
    ]);
  });

  test("who manages whom matches the database rule", () => {
    // Stage 4: parents and students too, but only through their record.
    expect(manageableRoles("proprietor")).toEqual(["school_admin", "teacher", "gate_officer", "parent", "student"]);
    expect(manageableRoles("school_admin")).toEqual(["teacher", "gate_officer", "parent", "student"]);
    expect(staffRolesFor("proprietor")).toEqual(["school_admin", "teacher", "gate_officer"]);
    expect(staffRolesFor("school_admin")).toEqual(["teacher", "gate_officer"]);
    expect(manageableRoles("teacher")).toEqual([]);
    expect(manageableRoles("gate_officer")).toEqual([]);
    expect(manageableRoles("parent")).toEqual([]);
    expect(manageableRoles("student")).toEqual([]);
  });
});
