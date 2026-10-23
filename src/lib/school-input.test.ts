import { expect, test } from "vitest";
import { checkSchoolInput, explainDatabaseError, readSchoolForm, type SchoolInput } from "./school-input";

const good: SchoolInput = {
  name: "Greenfield College",
  shortName: "Greenfield",
  subdomain: "greenfield",
  brandColor: "#065F46",
  tintColor: "#ECFDF5",
  address: "",
};

test("a complete, readable school passes", () => {
  expect(checkSchoolInput(good, { checkSubdomain: true })).toEqual({});
});

test("the form is tidied: spaces trimmed, address lowercased, colours in capitals", () => {
  const form = new FormData();
  form.set("name", "  Greenfield College ");
  form.set("short_name", "Greenfield");
  form.set("subdomain", " GreenField ");
  form.set("brand_color", "065f46");
  form.set("tint_color", "#ecfdf5");
  expect(readSchoolForm(form)).toEqual({ ...good, address: "" });
});

test("each problem gets its own plain message", () => {
  const errors = checkSchoolInput(
    { name: "G", shortName: "", subdomain: "console", brandColor: "#FFD700", tintColor: "#13202F", address: "" },
    { checkSubdomain: true },
  );
  expect(errors.name).toMatch(/full name/);
  expect(errors.shortName).toMatch(/short name/);
  expect(errors.subdomain).toBe("That web address is reserved. Try another.");
  expect(errors.brandColor).toMatch(/darker colour/);
  expect(errors.tintColor).toMatch(/lighter colour/);
});

test("a badly formed web address and colour code are explained", () => {
  const errors = checkSchoolInput({ ...good, subdomain: "st marys", brandColor: "green" }, { checkSubdomain: true });
  expect(errors.subdomain).toMatch(/lowercase letters/);
  expect(errors.brandColor).toMatch(/#065F46/);
});

test("editing does not re-check the web address, which cannot change", () => {
  expect(checkSchoolInput({ ...good, subdomain: "" }, { checkSubdomain: false })).toEqual({});
});

test("database refusals become plain English", () => {
  expect(explainDatabaseError({ code: "23505" })).toBe("That web address is already taken. Try another.");
  expect(
    explainDatabaseError({ code: "23514", message: 'violates check constraint "schools_brand_readable"' }),
  ).toMatch(/darker colour/);
  expect(explainDatabaseError({ code: "42501" })).toBe("Only the platform owner can do this.");
  expect(explainDatabaseError({ code: "XX000" })).toMatch(/nothing was saved/);
});
