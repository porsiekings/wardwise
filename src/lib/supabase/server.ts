import { createServerClient } from "@supabase/ssr";
import { createClient } from "@supabase/supabase-js";
import { cookies } from "next/headers";
import { connection } from "next/server";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!;

/** Acts as the signed-in person, using their session cookie. */
export async function createSessionClient() {
  // Always per request: the sign-in check reads the clock, which must never be prerendered.
  await connection();
  const cookieStore = await cookies();
  return createServerClient(url, key, {
    cookies: {
      getAll: () => cookieStore.getAll(),
      setAll(cookiesToSet) {
        try {
          for (const { name, value, options } of cookiesToSet) {
            cookieStore.set(name, value, options);
          }
        } catch {
          // Pages cannot set cookies; the proxy refreshes the session instead.
        }
      },
    },
  });
}

/** Acts as an anonymous visitor: for public pages only. */
export function createPublicClient() {
  return createClient(url, key, { auth: { persistSession: false } });
}
