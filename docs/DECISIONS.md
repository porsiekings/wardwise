# Wardwise: decisions log and PRD v1.2 changes

Where this file differs from `PRD.pdf` (v1.0, 15 October 2026), **this file wins**.
Add new decisions at the bottom with the date. Ask the owner before changing anything here.

## PRD v1.2: approved changes (October 2026)

PRD v1.1 (one separate installation per school) is **replaced** by v1.2 below.

1. **Product.** Wardwise is a **SaaS** sold to many schools. Samdeb School is the first (pilot) school. Echelon may follow as a later customer.
2. **Architecture: one shared platform, locked separation** (PRD 6.1, FR-1.1, FR-1.2, FR-1.4).
   - All schools run on one platform. Every record carries `school_id`, and database row-level security locks it to its school.
   - Each school has its own subdomain (`<school>.wardwise.ng`), name, logo, colours, settings and data.
   - Adding a school is configuration only, through the platform owner console.
3. **No school switching** (FR-1.3 changed). School users, including each school's proprietor, see only their own school. There are no combined reports for school users.
4. **Platform owner console (new).** For the owner only: add and configure schools, view usage. Any access to a school's data is audit-logged and disclosed to schools in writing.
5. **Roles.** The six PRD roles exist inside each school. The proprietor (super admin) belongs to one school; each school has its own, different person. A separate platform owner role sits above all schools.
6. **Gate (FR-5.5 changed).** A card from another school shows **"Card not recognised"**. The app never reveals that the card exists at another school.
7. **Public website (new).** Each school gets public pages from the same app: homepage with motto and story, about, admissions information, news and events, gallery, contact, and a "Portal login" button. A simple editor lets school admins update text, news and photos. Public pages never show children's data.
8. **SaaS business features (new, later phase).** Plans and pricing, school subscriptions and billing, and new-school sign-up.
9. **Rollout (PRD section 15 changed).** Pilot at **Samdeb** first, not Echelon.
10. **Technical choices (PRD section 12).** Supabase (PostgreSQL, row-level security, Auth, Storage, jobs), London region; Next.js PWA proposed; Vercel hosting. WordPress is **not** used for the SaaS.

## Other decisions

- **Name:** Wardwise ("your ward" is how Nigerian schools refer to a child).
- **Classes:** JSS 1 to SS 3, with arms (A, B and so on).
- **Samdeb brand:** green **#065F46**, confirmed by the owner. Gold accent #D97706 is unconfirmed. Logo to come.
- **Echelon brand:** blue #0A3D8F and white (for later).
- **Gate behaviour:**
  - Green "saved" screens clear after 3 seconds; amber and red wait for the officer.
  - A scan after check-out shows amber "Already left, confirm re-entry?" (PRD section 8).
  - The duplicate-scan window is 30 seconds by default, set per school.
- **Samdeb times:** an earlier draft used 8:00 start, 8:15 late, 3:30 close. **Not yet confirmed.**
- **Design system:** Stage 1 tokens and components. See DESIGN.md. Samdeb's brand green must stay clearly different from the gate "saved" green; check this in Stage 6.
- **Hosting cost estimate (Stage 3):** about US$35 to 50 a month at the start; to be re-checked for a single shared platform.
- **23 October 2026, Stage 0 tools confirmed:** Next.js 16.4 with TypeScript and Tailwind; Supabase CLI 2.122 (local, in Docker); Vitest, pgTAP and Playwright (360px Android profile); GitHub Actions on Node 24. The app runs on port 3000 (or the next free port); browser tests use port 3100.

## Completed work (reference)

- Stage 1 (approved): design system: https://claude.ai/artifact/Pn7z4sGkX5hWT2NBae1Ukk
- Stage 2 (approved): clickable prototypes, Echelon https://claude.ai/artifact/7Y6H8uru6ckXSkYPGVCPuW and Samdeb https://claude.ai/artifact/7vR9z8tBFQVdoPTqxrmfkx
- Stage 3 (approved, now to adapt for multi-school): architecture document https://claude.ai/artifact/G4YCErkzxgwAwEQ6aYxkzm and `reference/schema-single-school.sql`
- An earlier Google AI Studio version (reference for ideas only; do not reuse its login, data or token code).

## Open items

1. **Legal:** a Nigerian lawyer to confirm that London data storage is acceptable under the NDPA 2023, plus a data processing agreement with each school and the terms of service.
2. **Name checks:** wardwise.ng or .com.ng domain, CAC business name, trademark, social handles.
3. **Samdeb details:** exact logo, gold accent, start, late and close times, real address and motto.
4. **Accounts:** GitHub (now); Supabase and Vercel (by Stage 10).
