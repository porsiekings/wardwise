# Wardwise

School management for Nigerian secondary schools, starting with gate check-in and check-out using QR ID cards and instant parent alerts.

- Project rules: [CLAUDE.md](CLAUDE.md)
- Requirements and decisions: [docs/](docs/)

## What you need

- Node.js 24 or newer
- Git for Windows
- Docker Desktop (with WSL 2), open and showing "Engine running"

## First time on a new computer

1. `npm install` installs the packages.
2. `npx playwright install chromium` installs the test browser.
3. `npm run db:start` starts the local database. The first run downloads a lot, so give it time.
4. Copy `.env.example` to `.env.local` and fill it in from what step 3 printed.

## Everyday commands

| Command | What it does |
| --- | --- |
| `npm run dev` | Starts the app at http://localhost:3000 |
| `npm run db:start` | Starts the local database (Docker must be open) |
| `npm run db:stop` | Stops the local database |
| `npm test` | Runs every check: code checks, unit, database and browser tests |

The local database dashboard (Supabase Studio) is at http://127.0.0.1:54323 while the database is running.

## Tests

- `npm run lint` and `npm run typecheck`: code checks
- `npm run test:unit`: unit tests (Vitest), in `src/**/*.test.tsx`
- `npm run test:db`: database tests (pgTAP), in `supabase/tests/`. The guard tests fail if any table lacks `school_id` or row-level security.
- `npm run test:e2e`: browser tests (Playwright) on a 360px phone screen, in `e2e/`

GitHub Actions runs `npm test` on every push.
