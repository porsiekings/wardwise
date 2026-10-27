# Wardwise

School management for Nigerian secondary schools, starting with gate check-in and check-out using QR ID cards and instant parent alerts.

- Project rules: [CLAUDE.md](CLAUDE.md)
- Requirements and decisions: [docs/](docs/)
- Database design: [docs/DATA-MODEL.md](docs/DATA-MODEL.md)

## What you need

- Node.js 24 or newer
- Git for Windows
- Docker Desktop (with WSL 2), open and showing "Engine running"

## First time on a new computer

1. `npm install` installs the packages.
2. `npx playwright install chromium` installs the test browser.
3. `npm run db:start` starts the local database. The first run downloads a lot, so give it time.
4. Copy `.env.example` to `.env.local` and fill it in from what step 3 printed.
5. Put your own name, email and a password (12+ characters) in the `OWNER_` lines of `.env.local`, then run `npm run owner:create`.

## Everyday commands

| Command | What it does |
| --- | --- |
| `npm run dev` | Starts the app at http://localhost:3000 |
| `npm run db:start` | Starts the local database (Docker must be open) |
| `npm run db:stop` | Stops the local database |
| `npm test` | Runs every check: code checks, unit, database, browser, design-quality and speed tests |
| `npm run screenshots` | Saves every screen at phone, tablet and laptop sizes to `screenshots/` |
| `npm run owner:create` | Creates or updates your platform owner account (local database only) |
| `npm run demo:accounts` | Creates invented staff for Samdeb and Echelon; their passwords go to `demo-accounts.local.md` (local only, never in Git) |
| `npm run demo:website` | Fills Samdeb's and Echelon's websites with invented demo text, news and stock photos (local only, never online). Run it after `demo:accounts` |
| `npm run demo:students` | Adds an invented school year, classes, 60 students and their parents to each demo school, plus one demo parent and one demo student login (in `demo-accounts.local.md`). Run it after `demo:accounts` |
| `npx supabase db reset` | Rebuilds the local database from scratch with the demo schools (removes test schools) |

## Web addresses (local)

If port 3000 is busy, `npm run dev` picks another port (for example 3001). Use that port in these addresses.

| Address | What it shows |
| --- | --- |
| http://localhost:3000 | The main "coming soon" page |
| http://console.localhost:3000 | The platform owner console (sign in with your owner account) |
| http://samdeb.localhost:3000 | Samdeb's page (demo school) |
| http://echelon.localhost:3000 | Echelon's page (demo school) |
| http://samdeb.localhost:3000/students | Samdeb's students, parents and spreadsheet import (proprietor and school admins) |
| http://samdeb.localhost:3000/cards | Samdeb's ID cards: make, print (PDF) and see counts (proprietor and school admins) |
| http://samdeb.localhost:3000/website | Samdeb's website editor (proprietor and school admins only) |
| http://samdeb.localhost:3000/sign-in | Samdeb staff sign-in (use `npm run demo:accounts` for demo staff) |

On the internet these become `wardwise.ng`, `console.wardwise.ng` and `samdeb.wardwise.ng`.

The local database dashboard (Supabase Studio) is at http://127.0.0.1:54323 while the database is running.

## Tests

- `npm run lint` and `npm run typecheck`: code checks
- `npm run test:unit`: unit tests (Vitest), in `src/**/*.test.ts(x)`
- `npm run test:db`: database tests (pgTAP), in `supabase/tests/`. The guard tests fail if any school table lacks `school_id` or row-level security, or if the locked platform area becomes reachable from the browser.
- `npm run test:e2e`: browser tests (Playwright), in `e2e/`. They include the **design quality checks** (`e2e/quality.spec.ts`): every screen at 360, 740 (phone sideways), 768, 1024 and 1440px for sideways scroll, cut-off or overlapping content and tap targets under 48px, plus WCAG 2.2 AA (axe), keyboard focus outlines and "reduce motion".
- `npm run test:speed`: Lighthouse on the production build. Performance, Accessibility and Best Practices must each be 90+ on mobile. Reports are saved to `lighthouse/`.

GitHub Actions runs `npm test` on every push.
