// Chooses which database a setup script works on.
//
//   npm run demo:accounts                -> the laptop database (settings from .env.local)
//   npm run demo:accounts -- --online    -> the online database (settings from .env.online.local)
//
// Online is only allowed for our own Supabase project (supabase/.temp/project-ref), only for
// Samdeb (owner, 24 November 2026), and only after typing the school's name to confirm.
// Everything stays invented sample data (CLAUDE.md rule 6).
import { existsSync, readFileSync } from "node:fs";
import { parseEnv } from "node:util";
import { createInterface } from "node:readline/promises";

const LOCAL_URL = /^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/;
export const ONLINE_FILE = ".env.online.local";
export const ONLINE_SCHOOLS = ["samdeb"];

/** Why this address may not be used, or null when it may. Kept separate so it can be tested. */
export function refusal({ online, url, projectRef }) {
  if (!online) {
    return LOCAL_URL.test(url ?? "")
      ? null
      : "Without --online this only works on the laptop database (NEXT_PUBLIC_SUPABASE_URL must be http://127.0.0.1:54321).";
  }
  if (!projectRef) return "No linked Supabase project found (supabase/.temp/project-ref).";
  if (url !== `https://${projectRef}.supabase.co`) {
    return `Online, NEXT_PUBLIC_SUPABASE_URL in ${ONLINE_FILE} must be https://${projectRef}.supabase.co.`;
  }
  return null;
}

function stop(message) {
  console.error(`\n${message}\n`);
  process.exit(1);
}

/** The database to use, after every check has passed. */
export async function target() {
  const online = process.argv.includes("--online");
  if (online) {
    if (!existsSync(ONLINE_FILE)) stop(`${ONLINE_FILE} is missing. See docs/ONLINE-DEMO.md.`);
    // The online settings replace the laptop ones for this run only.
    Object.assign(process.env, parseEnv(readFileSync(ONLINE_FILE, "utf8")));
  }
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
  const secretKey = process.env.SUPABASE_SECRET_KEY ?? "";
  const projectRef = existsSync("supabase/.temp/project-ref")
    ? readFileSync("supabase/.temp/project-ref", "utf8").trim()
    : "";

  const reason = refusal({ online, url, projectRef });
  if (reason) stop(reason);
  if (!secretKey) stop(`SUPABASE_SECRET_KEY is missing from ${online ? ONLINE_FILE : ".env.local"}.`);

  if (online) {
    console.log(`\nThis writes invented sample data for Samdeb to the ONLINE database:\n  ${url}`);
    const rl = createInterface({ input: process.stdin, output: process.stdout });
    const answer = (await rl.question("Type samdeb to continue: ")).trim().toLowerCase();
    rl.close();
    if (answer !== "samdeb") stop("Stopped. Nothing was changed.");
  }

  return {
    online,
    url,
    secretKey,
    notesFile: online ? "demo-accounts.online.local.md" : "demo-accounts.local.md",
    wantSchool: (subdomain) => !online || ONLINE_SCHOOLS.includes(subdomain),
  };
}
