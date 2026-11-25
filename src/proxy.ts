import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { rootDomains, siteAddresses, siteForHost } from "@/lib/hosts";

// Sends each web address to its part of the app:
//   localhost / wardwise.ng                 -> the main pages
//   console.localhost / console.wardwise.ng -> src/app/console
//   samdeb.localhost / samdeb.wardwise.ng   -> src/app/s/[subdomain]
export async function proxy(request: NextRequest) {
  const site = siteForHost(
    request.headers.get("host"),
    rootDomains(process.env.ROOT_DOMAINS),
    siteAddresses(process.env.SITE_ADDRESSES),
  );
  const url = request.nextUrl.clone();
  const path = url.pathname;

  // The internal folders can never be opened by typing their path.
  const internal = path === "/console" || path.startsWith("/console/") || path.startsWith("/s/");

  if (site.kind === "root") {
    if (internal) url.pathname = "/not-found";
    return NextResponse.rewrite(url);
  }
  if (site.kind === "unknown") {
    url.pathname = "/not-found";
    return NextResponse.rewrite(url);
  }
  if (site.kind === "school") {
    url.pathname = `/s/${site.subdomain}${path === "/" ? "" : path}`;
    // The public homepage needs no sign-in, so it skips the session work and stays fast.
    return path === "/" ? NextResponse.rewrite(url) : rewriteWithFreshSession(request, url);
  }

  url.pathname = `/console${path === "/" ? "" : path}`;
  return rewriteWithFreshSession(request, url);
}

// Keeps the signed-in session fresh. Sessions are stored per web address, so a sign-in
// at samdeb.wardwise.ng never works at echelon.wardwise.ng or the console.
async function rewriteWithFreshSession(request: NextRequest, url: URL) {
  let response = NextResponse.rewrite(url, { request });
  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    {
      cookies: {
        getAll: () => request.cookies.getAll(),
        setAll(cookiesToSet, headers) {
          for (const { name, value } of cookiesToSet) request.cookies.set(name, value);
          response = NextResponse.rewrite(url, { request });
          for (const { name, value, options } of cookiesToSet) {
            response.cookies.set(name, value, options);
          }
          for (const [k, v] of Object.entries(headers ?? {})) response.headers.set(k, v);
        },
      },
    },
  );
  await supabase.auth.getClaims();
  return response;
}

export const config = {
  // Skip Next.js's own files and the files every site shares.
  matcher: ["/((?!_next/static|_next/image|favicon.ico|manifest.webmanifest|robots.txt|sw.js|icons/).*)"],
};
