// Checks the "Add a school" and "Edit school" forms before saving, and turns
// database refusals into plain English. The database runs the same rules.

import { contrast, INK, MIN_CONTRAST, normaliseHex, WHITE } from "./colours";
import { isValidSubdomain, RESERVED_SUBDOMAINS } from "./hosts";

export type SchoolInput = {
  name: string;
  shortName: string;
  subdomain: string;
  brandColor: string;
  tintColor: string;
  address: string;
};

export type FieldErrors = Partial<Record<keyof SchoolInput, string>>;

export function readSchoolForm(form: FormData): SchoolInput {
  const text = (key: string) => String(form.get(key) ?? "").trim();
  return {
    name: text("name"),
    shortName: text("short_name"),
    subdomain: text("subdomain").toLowerCase(),
    brandColor: normaliseHex(text("brand_color")) ?? text("brand_color"),
    tintColor: normaliseHex(text("tint_color")) ?? text("tint_color"),
    address: text("address"),
  };
}

export function checkSchoolInput(input: SchoolInput, opts: { checkSubdomain: boolean }): FieldErrors {
  const errors: FieldErrors = {};

  if (input.name.length < 2 || input.name.length > 120) {
    errors.name = "Enter the school's full name (2 to 120 characters).";
  }
  if (input.shortName.length < 2 || input.shortName.length > 40) {
    errors.shortName = "Enter a short name (2 to 40 characters), for example Samdeb.";
  }
  if (opts.checkSubdomain) {
    if ((RESERVED_SUBDOMAINS as readonly string[]).includes(input.subdomain)) {
      errors.subdomain = "That web address is reserved. Try another.";
    } else if (!isValidSubdomain(input.subdomain)) {
      errors.subdomain =
        "Use 3 to 30 lowercase letters, numbers or hyphens, for example greenfield or st-marys.";
    }
  }

  const brand = normaliseHex(input.brandColor);
  if (!brand) {
    errors.brandColor = "Enter a colour code like #065F46.";
  } else if (contrast(brand, WHITE) < MIN_CONTRAST) {
    errors.brandColor = "White text can't be read on this colour. Choose a darker colour.";
  }

  const tint = normaliseHex(input.tintColor);
  if (!tint) {
    errors.tintColor = "Enter a colour code like #ECFDF5.";
  } else if (contrast(tint, INK) < MIN_CONTRAST) {
    errors.tintColor = "Dark text can't be read on this tint. Choose a lighter colour.";
  }

  return errors;
}

/** Plain-English message for a refusal from the database. */
export function explainDatabaseError(error: { code?: string; message?: string }): string {
  const message = error.message ?? "";
  if (error.code === "23505") return "That web address is already taken. Try another.";
  if (error.code === "42501") return "Only the platform owner can do this.";
  if (error.code === "23514") {
    if (message.includes("schools_subdomain_reserved")) return "That web address is reserved. Try another.";
    if (message.includes("schools_subdomain_format")) {
      return "Use 3 to 30 lowercase letters, numbers or hyphens for the web address.";
    }
    if (message.includes("schools_brand_readable")) {
      return "White text can't be read on this brand colour. Choose a darker colour.";
    }
    if (message.includes("schools_tint_readable")) {
      return "Dark text can't be read on this tint. Choose a lighter colour.";
    }
    return "Some details aren't valid. Check the form and try again.";
  }
  return "Something went wrong and nothing was saved. Please try again.";
}
