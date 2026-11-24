// Works out which part of Wardwise a web address belongs to.
// The address only chooses WHICH PAGE to show. It is never used to decide
// what data someone may see: that is decided on the server (CLAUDE.md rule 2).

export const RESERVED_SUBDOMAINS = [
  "www",
  "console",
  "admin",
  "api",
  "app",
  "mail",
  "support",
  "status",
] as const;

export type Site =
  | { kind: "root" }
  | { kind: "console" }
  | { kind: "school"; subdomain: string }
  | { kind: "unknown" };

/** Root domains from the ROOT_DOMAINS setting, for example "localhost,wardwise.ng". */
export function rootDomains(setting: string | undefined): string[] {
  const list = (setting ?? "localhost")
    .split(",")
    .map((d) => d.trim().toLowerCase())
    .filter(Boolean);
  // Longest first, so "192.168.1.5.nip.io" wins over "nip.io".
  return list.sort((a, b) => b.length - a.length);
}

/**
 * Extra whole addresses from the SITE_ADDRESSES setting, for hosting that can't give each school
 * a subdomain (free `.vercel.app` addresses). For example
 * "console=wardwise-console.vercel.app, samdeb=samdeb-wardwise.vercel.app".
 * Each entry names "console" or a school's subdomain. Anything else is ignored.
 */
export function siteAddresses(setting: string | undefined): Map<string, Site> {
  const map = new Map<string, Site>();
  for (const entry of (setting ?? "").split(",")) {
    const [rawName, rawHost] = entry.split("=");
    const name = rawName?.trim().toLowerCase();
    const host = rawHost?.trim().toLowerCase().replace(/\.$/, "");
    if (!name || !host || !/^[a-z0-9.-]+$/.test(host)) continue;
    if (name === "console") map.set(host, { kind: "console" });
    else if (isValidSubdomain(name)) map.set(host, { kind: "school", subdomain: name });
  }
  return map;
}

/** The whole address given to a school (or "console") in SITE_ADDRESSES, if there is one. */
export function addressFor(name: string, addresses: Map<string, Site>): string | undefined {
  for (const [host, site] of addresses) {
    if (site.kind === "console" && name === "console") return host;
    if (site.kind === "school" && site.subdomain === name) return host;
  }
  return undefined;
}

export function siteForHost(
  host: string | null,
  roots: string[],
  addresses: Map<string, Site> = new Map(),
): Site {
  if (!host) return { kind: "unknown" };
  const hostname = host.toLowerCase().replace(/:\d+$/, "").replace(/\.$/, "");
  const named = addresses.get(hostname);
  if (named) return named;

  for (const root of roots) {
    if (hostname === root || hostname === `www.${root}`) return { kind: "root" };
    if (!hostname.endsWith(`.${root}`)) continue;

    const sub = hostname.slice(0, -(root.length + 1));
    if (sub === "console") return { kind: "console" };
    if (sub.includes(".") || !isValidSubdomain(sub)) return { kind: "unknown" };
    return { kind: "school", subdomain: sub };
  }
  return { kind: "unknown" };
}

/** Same rule as the database: 3 to 30 lowercase letters, digits and hyphens, not reserved. */
export function isValidSubdomain(value: string): boolean {
  return (
    /^[a-z0-9][a-z0-9-]{1,28}[a-z0-9]$/.test(value) &&
    !(RESERVED_SUBDOMAINS as readonly string[]).includes(value)
  );
}
