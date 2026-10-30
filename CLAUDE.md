# CLAUDE.md: Wardwise

Read this file at the start of every session. It is the rule book for this project.

## The product

**Wardwise** is a school management SaaS for Nigerian secondary schools (JSS 1 to SS 3).
Its first feature, and the heart of the MVP, is **gate check-in and check-out with QR ID cards and instant parent alerts**.
It grows into student records, attendance, portals, academics and fees, following the PRD phases.

- **First school (pilot):** Samdeb School, Ikotun, Lagos.
- **Later customers:** Echelon School, then other schools.
- **Owner and developer:** Ayomiposi Kingsley Adeparusi (not a professional developer; builds with Claude Code on Windows).

## Source of truth

1. `docs/PRD.pdf`: the original PRD (v1.0).
2. `docs/DECISIONS.md`: approved changes (PRD v1.2) and every later decision. Where it differs from the PRD, DECISIONS.md wins.
3. `docs/DESIGN.md`: colours, type, sizes and gate screens.
4. `docs/reference/`: earlier designs to adapt, not copy blindly.

**Ask before changing anything in the PRD or DECISIONS.md.** Never invent requirements.

## How we work

- Build **one stage at a time**. Never start the next stage until the owner replies **"approved"**.
- For every stage, reply in this order:
  1. **Plan:** what you will build, in plain words, with one everyday analogy. Use plan mode; change no files yet.
  2. **Build** it, after the owner agrees to the plan.
  3. **Test** it and show the results. Never skip tests.
  4. **Try it:** exact steps for the owner to try it on a Windows laptop and an Android phone.
  5. **Done-when check** against the PRD and DECISIONS.md.
  6. **Screenshots** of every new or changed screen at phone (360px), tablet (768px) and laptop (1024px+) sizes.
  7. **Questions**, maximum 3.
- Keep explanations short and simple. The owner is not a developer.
- If something is unclear, make a sensible assumption, state it in one line, and continue.
- After an approved stage: all tests pass, then commit with a clear message and push to GitHub.
- Record every new decision in `docs/DECISIONS.md` with the date.

## Non-negotiable rules

1. **Mobile-first.** Works on low-cost Android phones (360px wide, slow data). Plain English screens.
2. **Every record belongs to a school.** One school must never see another school's data.
   - Every table has `school_id uuid not null`.
   - Row-level security is enabled on every table, with a policy for every role.
   - A user's school comes from their account membership on the server, **never** from anything the browser sends.
   - School users can never switch schools. Only the platform owner console works across schools, and every use of it is audit-logged.
   - **Automated tests prove separation** for every table and every role, and they run on every push.
3. **QR codes hold random tokens**, never student IDs or school names: at least 20 characters from a cryptographically secure generator. Disabled immediately on reissue. Visible to school admins only.
4. **Children's data:** collect only what is needed, follow the Nigeria Data Protection Act 2023, and **log every view of sensitive records**.
5. **Messaging and payments run in sandbox or test mode with fake data only.** Never contact real parents or take real money until the owner approves in writing.
6. **Demo data only** until the owner says otherwise. Use invented names, clearly fake phone numbers (for example 0800 000 0001) and no real photos (initials instead).
7. **Secrets never go in Git.** Use `.env.local`, listed in `.gitignore`. Provide `.env.example`.
8. **Design quality standard** (DECISIONS.md, 23 October 2026). Every screen must be beautiful, seamless and responsive:
   - Looks intentional at 360, 768, 1024 and 1440px+, portrait and landscape: no sideways scroll, cut-off or overlap.
   - Works with touch, mouse and keyboard, with a visible focus outline. Meets WCAG 2.2 AA.
   - Lighthouse 90+ (Performance, Accessibility, Best Practices, mobile) for the public homepage and gate screen. Images optimised, fonts self-hosted. Exception until Stage 10: a homepage full of photos needs Performance 80+ (DECISIONS, 24 October 2026).
   - Designed loading, empty and error states in plain English. Subtle transitions that respect "reduce motion". No layout jumps.
   - Distinctive, following DESIGN.md, with the school's brand colour as the hero. The public homepage feels custom-made, not a template.
   - Automated checks prove the first four points in every stage, and screenshots at three sizes come before each approval.

## Technical plan (Stage 3, adapted for SaaS; confirm in the Stage 0 plan)

- **App:** TypeScript and React (Next.js proposed), a mobile-first PWA. Phone camera scanning in the browser; handheld USB scanners act as a keyboard.
- **Backend:** Supabase (PostgreSQL with row-level security, Auth, private Storage, scheduled jobs). Local development with the Supabase CLI and Docker Desktop.
- **One shared platform, many schools.** Each school gets its own subdomain, for example `samdeb.wardwise.ng`, and its own branding.
- **Gate rule inside the database** (one function): unknown card, disabled card, inactive student, duplicate, already left (confirm re-entry), check-in or check-out, late.
- **Messages:** a queue, so the scan never waits. WhatsApp first, SMS fallback, retries, delivery status.
- **Hosting:** Vercel (app) and Supabase (London region). The data-location legal check is still pending (see DECISIONS.md).
- **Tests:** database tests (pgTAP via `supabase test db`), unit tests, and browser tests (Playwright) at 360px. GitHub Actions runs all tests on every push.

## Stage plan

| Stage | Build |
| --- | --- |
| 0 | Project setup: app skeleton, local Supabase, test tools, GitHub, CI |
| 1 | Platform foundation: schools, subdomains, platform owner console, "Add a school"; multi-school database design (adapt `docs/reference/schema-single-school.sql`) |
| 2 | Accounts: login, six roles per school, audit log, cross-school separation tests |
| 3 | Public website pages per school (homepage with motto, about, admissions, contact) plus a simple editor |
| 4 | Students and guardians, spreadsheet import |
| 5 | ID cards and QR tokens, bulk print PDF, reissue |
| 5b | Design of the signed-in pages: new navigation, role home pages, every page restyled (DECISIONS, 28 October 2026) |
| 6 | Gate check-in and check-out (camera, handheld scanner, manual) |
| 7 | Parent notifications (sandbox WhatsApp, SMS fallback, templates, delivery tracking) |
| 8 | Attendance and reports (Excel and PDF) |
| 9 | Admin Today dashboard and per-school settings |
| 10 | MVP hardening: every PRD acceptance test, 100 students in 10 minutes, online demo, homepage with photos at Lighthouse 90+ |
| 11 | Samdeb pilot (after legal check and written consent) |
| Later | SaaS billing and school sign-up; parent, student and teacher portals; academics; progress and messaging (PRD 6.17); fees; security review; device QA; deployment runbook |

## Windows notes

- Use PowerShell or the VS Code terminal. Git for Windows must be installed.
- Docker Desktop needs WSL 2 switched on for local Supabase.
- Give the owner commands one at a time, and say what each one does.
