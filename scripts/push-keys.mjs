// Makes the push keys for the online site (Stage 10c-4) and saves them in
// push-keys.online.local.md (never in Git: *.local.md is ignored). The owner copies them from
// that file into Vercel. Nothing is printed on screen. Run once: npm run push:keys
import { existsSync, writeFileSync } from "node:fs";
import webpush from "web-push";

const file = "push-keys.online.local.md";
if (existsSync(file)) {
  console.log(`${file} already exists. Use the keys in it (delete the file first to make new ones).`);
  process.exit(0);
}
const { publicKey, privateKey } = webpush.generateVAPIDKeys();
writeFileSync(
  file,
  `# Push keys for the online site (keep private, never in Git)

Add these three in Vercel: Project "wardwise", Settings, Environment Variables.
Mark VAPID_PRIVATE_KEY as Sensitive. Then redeploy.

| Name | Value |
| --- | --- |
| NEXT_PUBLIC_VAPID_PUBLIC_KEY | ${publicKey} |
| VAPID_PRIVATE_KEY | ${privateKey} |
| VAPID_SUBJECT | https://wardwise-ten.vercel.app |

If the private key is ever shared by mistake: delete this file, run npm run push:keys again,
replace both keys in Vercel, and parents turn alerts on again.
`,
);
console.log(`Push keys saved in ${file}. Open it to copy them into Vercel.`);
