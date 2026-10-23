// npm run owner:create
// Creates the platform owner account on the LOCAL database, using
// OWNER_EMAIL, OWNER_PASSWORD and OWNER_NAME from .env.local.
import { ensureOwner } from "./owner.mjs";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
const secretKey = process.env.SUPABASE_SECRET_KEY ?? "";
const email = (process.env.OWNER_EMAIL ?? "").trim();
const password = process.env.OWNER_PASSWORD ?? "";
const fullName = (process.env.OWNER_NAME ?? "").trim() || "Platform owner";

function stop(message) {
  console.error(`\n${message}\n`);
  process.exit(1);
}

if (!/^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/.test(url)) {
  stop("For now this only works on the local database (NEXT_PUBLIC_SUPABASE_URL must be http://127.0.0.1:54321).");
}
if (!secretKey) stop("SUPABASE_SECRET_KEY is missing from .env.local. See .env.example.");
if (!email) stop("OWNER_EMAIL is missing from .env.local.");
if (password.length < 12) stop("OWNER_PASSWORD in .env.local must be at least 12 characters.");

try {
  await ensureOwner({ url, secretKey, email, password, fullName });
  console.log(`\nOwner account ready: ${email}\nSign in at http://console.localhost:3000/sign-in\n`);
} catch (error) {
  stop(`Could not create the owner account: ${error.message ?? error}\nIs the local database running? Try: npm run db:start`);
}
