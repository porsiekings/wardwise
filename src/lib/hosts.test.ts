import { describe, expect, test } from "vitest";
import { addressFor, isValidSubdomain, rootDomains, siteAddresses, siteForHost } from "./hosts";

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

describe("siteAddresses (whole addresses for free hosting)", () => {
  const addresses = siteAddresses(
    "console=wardwise-console.vercel.app, samdeb=Samdeb-Wardwise.vercel.app, www=x.vercel.app, bad, =y.vercel.app, echelon=evil/path",
  );

  test.each([
    ["wardwise-console.vercel.app", { kind: "console" }],
    ["samdeb-wardwise.vercel.app:443", { kind: "school", subdomain: "samdeb" }],
    ["x.vercel.app", { kind: "unknown" }],
    ["wardwise-ten.vercel.app", { kind: "root" }],
    ["other.vercel.app", { kind: "unknown" }],
  ])("%s", (host, expected) => {
    expect(siteForHost(host, rootDomains("wardwise-ten.vercel.app"), addresses)).toEqual(expected);
  });

  test("only console and valid school names are kept", () => {
    expect([...addresses.keys()]).toEqual(["wardwise-console.vercel.app", "samdeb-wardwise.vercel.app"]);
  });

  test("finds a school's own address", () => {
    expect(addressFor("samdeb", addresses)).toBe("samdeb-wardwise.vercel.app");
    expect(addressFor("console", addresses)).toBe("wardwise-console.vercel.app");
    expect(addressFor("echelon", addresses)).toBeUndefined();
  });

  test("an empty setting changes nothing", () => {
    expect(siteAddresses(undefined).size).toBe(0);
    expect(siteForHost("samdeb.localhost", rootDomains(undefined), siteAddresses(""))).toEqual({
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
