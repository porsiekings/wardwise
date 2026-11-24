// npm run owner:create              (laptop database, settings from .env.local)
// npm run owner:create -- --online  (online database, settings from .env.online.local)
// Creates the platform owner account from OWNER_EMAIL, OWNER_PASSWORD and OWNER_NAME.
import { ensureOwner } from "./owner.mjs";
import { target } from "./target.mjs";

function stop(message) {
  console.error(`\n${message}\n`);
  process.exit(1);
}

const { online, url, secretKey } = await target();
const file = online ? ".env.online.local" : ".env.local";
const email = (process.env.OWNER_EMAIL ?? "").trim();
const password = process.env.OWNER_PASSWORD ?? "";
const fullName = (process.env.OWNER_NAME ?? "").trim() || "Platform owner";

if (!email) stop(`OWNER_EMAIL is missing from ${file}.`);
if (password.length < 12) stop(`OWNER_PASSWORD in ${file} must be at least 12 characters.`);

try {
  await ensureOwner({ url, secretKey, email, password, fullName });
  const signIn = online ? "https://wardwise-console.vercel.app/sign-in" : "http://console.localhost:3000/sign-in";
  console.log(`\nOwner account ready: ${email}\nSign in at ${signIn}\n`);
} catch (error) {
  stop(
    `Could not create the owner account: ${error.message ?? error}` +
      (online ? "" : "\nIs the local database running? Try: npm run db:start"),
  );
}
