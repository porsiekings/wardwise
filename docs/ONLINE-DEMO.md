# Online demo (staging): how it is set up

The online demo is a copy of Wardwise on the internet, for showing schools. It uses **demo data and practice messaging only** (CLAUDE.md rules 5 and 6). Nothing in it can reach a real phone or take real money.

It is live at `wardwise-ten.vercel.app` (Vercel project `wardwise`, set up 24 November 2026). These are the steps, done one at a time, with Claude giving each click.

## What it needs

| Part | Plan | Cost | Who creates it |
| --- | --- | --- | --- |
| Database: Supabase project, **London** region | Free for the demo; Pro (about US$25 a month) for daily backups from the pilot | US$0 now | The owner (Claude can't create accounts) |
| App: Vercel project linked to the GitHub repository | Hobby (free) for the demo | US$0 | The owner |
| Web address with school subdomains (`samdeb.…`) | A domain the owner buys, or a cheap temporary one | about ₦20–40k a year for `.ng` | The owner |

## Steps (later, one at a time)

1. **Supabase:** create a project in London. Turn on **Authenticator app (TOTP)** two-step under Authentication → Multi-factor. Set the login limits (Authentication → Rate limits) to the defaults, not the raised test values in `supabase/config.toml`.
2. **Database:** link this repository and push the migrations (`npx supabase link`, then `npx supabase db push`). Claude runs these with the owner watching.
3. **Vercel:** import the GitHub repository. Add the settings from `.env.example`:
   - `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SECRET_KEY` (from the Supabase project).
   - `ROOT_DOMAINS` (the demo's web address).
   - `MESSAGING_MODE=sandbox` (the only value the app accepts).
   - `MESSAGES_SECRET` (long random text).
   - **Leave `SHOW_PRACTICE_CODES` empty.**
4. **Web address:** add the domain and a wildcard `*.domain` in Vercel, and point the domain's DNS at Vercel.
   - **Until wardwise.ng is bought (free `.vercel.app` addresses):** in Vercel → Settings → Domains, add `wardwise-console.vercel.app` and one address per school (for example `samdeb-wardwise.vercel.app`). Then set `SITE_ADDRESSES` to `console=wardwise-console.vercel.app, samdeb=samdeb-wardwise.vercel.app`, and add each address under Supabase → Authentication → URL Configuration → Redirect URLs as `https://<address>/**`, so password-reset links work.
5. **Message sender every minute:** in the Supabase SQL editor, switch on `pg_net` and schedule a call to the app. The secret goes in Supabase Vault, never in Git:

   ```sql
   select vault.create_secret('<MESSAGES_SECRET>', 'messages_secret');
   select cron.schedule('wardwise-send-messages', '* * * * *', $$
     select net.http_post(
       url := 'https://wardwise-ten.vercel.app/api/messages/send',
       headers := jsonb_build_object('authorization', 'Bearer ' ||
         (select decrypted_secret from vault.decrypted_secrets where name = 'messages_secret'))
     ) $$);
   ```

   (Vercel's free plan only allows a daily timer, so the database's own timer does this.)
6. **Demo data** (done 24 November 2026), Samdeb only:
   - Put the online settings in `.env.online.local` (never in Git): `NEXT_PUBLIC_SUPABASE_URL`, `SUPABASE_SECRET_KEY`, `OWNER_NAME`, `OWNER_EMAIL`, `OWNER_PASSWORD`, `MESSAGES_SECRET`.
   - `npm run owner:create -- --online`, then sign in to the console, set up two-step, and **Add a school**: Samdeb School, Samdeb, `samdeb`, `#065F46`, `#ECFDF5`.
   - `npm run demo:accounts -- --online`, `npm run demo:students -- --online`, `npm run demo:website -- --online`. Each asks you to type `samdeb`. Passwords go to `demo-accounts.online.local.md`.
6b. **Push alerts for parents** (Stage 10c-4): `npm run push:keys` saves new keys in `push-keys.online.local.md` (never in Git). Add `VAPID_PRIVATE_KEY` and `VAPID_SUBJECT` in Vercel as **Secret**, and `NEXT_PUBLIC_VAPID_PUBLIC_KEY` separately as **Config** (Vercel refuses a public key as Secret). Then redeploy without the build cache. Done and tested on the owner's Android phone on 25 November 2026. Real pushes go only to parents with practice numbers (0800 000 ...).
7. **Uptime check:** a free uptime monitor watching `https://<demo address>/api/health` every 5 minutes, emailing the owner if it fails.
8. **Checks:** `npm run test:load` against the demo (with `LOAD_TEST_ALLOW_REMOTE=1`), then sign in on an Android phone, scan a demo card and see the practice message.

## Backups

- **Free plan:** no automatic backups. Demo data only, so nothing is lost that can't be made again.
- **From the pilot (Pro plan):** daily automatic backups kept 7 days. `npm run test:restore` shows how a restore is checked: copy out, restore into an empty database, compare every table.
