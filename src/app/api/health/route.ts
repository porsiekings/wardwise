import { createPublicClient } from "@/lib/supabase/server";

// GET /api/health on the main address: for uptime monitoring (PRD section 12, observability).
// It says only whether the app can reach the database, never anything about any school.
export async function GET() {
  const started = Date.now();
  const { error } = await createPublicClient().rpc("school_public", { p_subdomain: "health-check" });
  const body = { ok: !error, database: error ? "unreachable" : "ok", ms: Date.now() - started };
  return Response.json(body, { status: error ? 503 : 200, headers: { "cache-control": "no-store" } });
}
