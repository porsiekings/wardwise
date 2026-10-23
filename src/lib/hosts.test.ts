import { describe, expect, test } from "vitest";
import { isValidSubdomain, rootDomains, siteForHost } from "./hosts";

const roots = rootDomains("localhost, wardwise.ng, 192.168.1.5.nip.io");

describe("siteForHost", () => {
  test.each([
    ["localhost:3000", { kind: "root" }],
    ["wardwise.ng", { kind: "root" }],
    ["www.wardwise.ng", { kind: "root" }],
    ["console.localhost:3000", { kind: "console" }],
    ["console.wardwise.ng", { kind: "console" }],
    ["samdeb.localhost:3100", { kind: "school", subdomain: "samdeb" }],
    ["SAMDEB.wardwise.ng", { kind: "school", subdomain: "samdeb" }],
    ["echelon.192.168.1.5.nip.io:3000", { kind: "school", subdomain: "echelon" }],
    ["console.192.168.1.5.nip.io", { kind: "console" }],
    ["a.b.wardwise.ng", { kind: "unknown" }],
    ["admin.wardwise.ng", { kind: "unknown" }],
    ["evil.com", { kind: "unknown" }],
    ["wardwise.ng.evil.com", { kind: "unknown" }],
  ])("%s", (host, expected) => {
    expect(siteForHost(host, roots)).toEqual(expected);
  });

  test("a missing address is unknown", () => {
    expect(siteForHost(null, roots)).toEqual({ kind: "unknown" });
  });

  test("defaults to localhost when the setting is empty", () => {
    expect(siteForHost("samdeb.localhost", rootDomains(undefined))).toEqual({
      kind: "school",
      subdomain: "samdeb",
    });
  });
});

describe("isValidSubdomain", () => {
  test.each(["samdeb", "st-marys", "abc", "school2026", "a".repeat(30)])("accepts %s", (s) => {
    expect(isValidSubdomain(s)).toBe(true);
  });

  test.each(["ab", "a".repeat(31), "-abc", "abc-", "Samdeb", "st marys", "st_marys", "console", "www", "api"])(
    "refuses %s",
    (s) => {
      expect(isValidSubdomain(s)).toBe(false);
    },
  );
});
