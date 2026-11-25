import { signStaffPhotos } from "@/lib/supabase/admin";
import { createSessionClient } from "@/lib/supabase/server";

// The signed-in person's own staff photo, for the menu. The page itself stays fast: the
// browser fetches this separately. Only your own photo, from your own membership.
export async function GET(_request: Request, ctx: RouteContext<"/s/[subdomain]/your-photo/image">) {
  const { subdomain } = await ctx.params;
  const supabase = await createSessionClient();
  const { data } = await supabase.rpc("member_me", { p_subdomain: subdomain });
  const path = (data as { photo_path: string | null }[] | null)?.[0]?.photo_path;
  if (!path) return new Response(null, { status: 404 });
  const links = await signStaffPhotos([path]);
  if (!links[path]) return new Response(null, { status: 404 });
  return new Response(null, {
    status: 302,
    headers: { Location: links[path], "Cache-Control": "private, max-age=300" },
  });
}
