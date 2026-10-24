import { NextResponse, type NextRequest } from "next/server";
import { createSessionClient } from "@/lib/supabase/server";

// The password-reset email links here. The one-time code signs the person in on this
// school's address, then they choose a new password.
export async function GET(request: NextRequest) {
  // After the address routing, request.url no longer carries the school's own address,
  // so build the next address from the Host the browser actually used.
  const host = request.headers.get("host") ?? "";
  const proto = request.headers.get("x-forwarded-proto") ?? (host.includes("localhost") ? "http" : "https");
  const to = (path: string) => NextResponse.redirect(`${proto}://${host}${path}`);

  const code = request.nextUrl.searchParams.get("code");
  if (code) {
    const supabase = await createSessionClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) return to("/change-password");
  }
  return to("/sign-in?link=expired");
}
