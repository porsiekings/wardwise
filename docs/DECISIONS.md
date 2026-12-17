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
- **Samdeb times:** confirmed by the owner on 2 November 2026: assembly (start) 7:45, close 3:30. Late after 7:45 sharp, no grace minutes (owner, 2 November 2026). (An earlier draft used 8:00, 8:15 and 3:30.)
- **Design system:** Stage 1 tokens and components. See DESIGN.md. Samdeb's brand green must stay clearly different from the gate "saved" green; check this in Stage 6.
- **Hosting cost estimate (Stage 3):** about US$35 to 50 a month at the start; to be re-checked for a single shared platform.
- **23 October 2026, Stage 0 tools confirmed:** Next.js 16.4 with TypeScript and Tailwind; Supabase CLI 2.122 (local, in Docker); Vitest, pgTAP and Playwright (360px Android profile); GitHub Actions on Node 24. The app runs on port 3000 (or the next free port); browser tests use port 3100.
- **23 October 2026, Stage 1 (platform foundation):**
  - **Platform area.** The few tables that sit above schools (the list of schools, the platform owner and the console log) live in a separate `platform` database area that the browser can't reach. They're used only through checked functions. CLAUDE.md's "every table has `school_id`" rule applies to all **school data** (the `public` area), and guard tests enforce both.
  - **Addresses.** The owner console is at `console.wardwise.ng` (locally `console.localhost`). Each school is at `<school>.wardwise.ng`. Reserved names that can't be schools: www, console, admin, api, app, mail, support, status. A school's web address can't change once created, so links and ID cards keep working.
  - **School colours** must be readable: white text on the brand colour and ink text on the tint, both at least 4.5:1.
  - **Start, late and close times** may stay empty until the school confirms them. The gate (Stage 6) won't run without them.
  - **Logo upload** moves to Stage 3 (website editor). The field exists now.
  - **Console "view usage"** waits until there's something to count (students and scans).
  - The full multi-school design is in `docs/DATA-MODEL.md`.
- **23 October 2026, design quality standard (approved by the owner):** every screen must be beautiful, seamless and responsive on every device.
  1. **Responsive everywhere.** Every screen must look intentional on 360px phones, 768px tablets, 1024px laptops and 1440px+ desktops, in portrait and landscape. No sideways scrolling, nothing cut off, nothing overlapping.
  2. **Works with every input.** Touch, mouse and keyboard, with a visible focus outline.
  3. **Accessible.** Meets WCAG 2.2 AA.
  4. **Fast on slow data.** Lighthouse scores 90+ for Performance, Accessibility and Best Practices on mobile, for the public homepage and the gate screen. Images are optimised and fonts self-hosted.
  5. **Seamless.** Every screen has a designed loading state, empty state and error state in plain English. Transitions are smooth and subtle, and switch off when "reduce motion" is on. Nothing jumps around while loading.
  6. **Beautiful and distinctive.** Follow `docs/DESIGN.md`. Samdeb green is the hero. The public homepage must feel like a premium, custom-designed school website, not a template.
  7. **Proof every stage.** Automated checks cover points 1 to 4. At the end of each stage, the owner sees screenshots of the new screens at phone, tablet and laptop sizes before approving.
- **23 October 2026, Stage 2 (accounts):**
  - **Signing in.** Staff sign in at their own school's address with an **email address or a Nigerian phone number**, plus a password.
    - Text messages stay off until Stage 7 (CLAUDE.md rule 5). Until then, a phone number signs in through a private sign-in name (`2348031234567@phone.wardwise.invalid`) that can never receive email.
  - **Public sign-up is off.** Accounts are created only from the owner console (proprietors) or by a school's proprietor and school admins.
  - **Passwords** must be at least 10 characters, with letters and numbers.
    - New accounts get a temporary password made by Wardwise. It's shown once, to be passed on privately, and the person must choose their own at first sign-in.
    - Anyone with an email address can reset by email. People who sign in with a phone number ask an admin for a new temporary password until SMS arrives (Stage 7).
  - **Who manages whom:**
    - The **proprietor** manages school admins, teachers and gate officers.
    - **School admins** manage teachers and gate officers.
    - Nobody can change their own role or switch off their own account.
    - The proprietor is set or replaced **only from the owner console**, and the previous proprietor is switched off at once.
  - **One school per account, for ever.** Someone who works at two schools gets two accounts.
    - A sign-in works only at that school's address, not at another school's or the console.
    - An account from another school sees the **same message as a wrong password**, so nobody can learn which school an email or phone number belongs to.
  - **Switching an account off** works instantly (every access rule checks it) and also blocks the sign-in account. Nothing is deleted.
  - **Each school's audit log** records sign-ins, password changes, accounts added, role changes, switch-offs and temporary passwords.
    - Anything the platform owner does or views at a school (setting or viewing the proprietor) is recorded there too, marked "by the Wardwise platform owner".
    - Nobody can change or delete it.
  - **Moved to later stages:**
    - Parent and student accounts: Stage 4, linked to student and guardian records.
    - Password reset by text message: Stage 7.
    - Two-step verification for proprietors and admins: Stage 10.
    - Automatic sign-out on shared gate phones: Stage 6.
- **24 October 2026, Stage 3 (school websites):**
  - **The look ("Version 4", chosen by the owner).** It mixes the earlier design versions:
    - The scrapbook style: Unbounded headings, Caveat handwriting notes, chunky outlined buttons and house colours.
    - Photo prints in the hero that visitors can flick through.
    - "A day at the school", house cheering, "Life at the school" tabs, parents' words, and a gallery where a photo can be tapped to enlarge it.
    - The school's brand colour leads, with gold, blue and red as supporting colours, so pages are not "all green".
  - **Safety is on every school's homepage.** The section "Know your ward is safe" shows Wardwise's main promise: a card is scanned at the gate and the parent gets a message. It is a small moving scene that pauses when "reduce motion" is on. It can't be switched off.
  - **"Free"** in the owner's brief was read as lively and open, **not** free of charge. Pricing is not decided here.
  - **Who edits:** only the proprietor and school admins edit the website, including news. Teachers don't (confirmed by the owner).
  - **Photos of students (option a):** a photo can only be uploaded after the admin ticks "I have permission to publish this photo". Each upload is recorded in the audit log with that confirmation.
    - Photos are shrunk in the browser, limited to 3 MB, and must be JPEG, PNG or WebP.
    - Each school can only add or remove photos in its own storage folder.
    - Every news or gallery photo needs a short description for people who can't see it.
  - **Text formatting** is simple and safe: paragraphs, headings, bold, bullet and numbered lists, and links (web, email and phone only). Anything typed that looks like code shows as plain text.
  - **Houses** have a name, a colour from a fixed readable set (brand, gold, blue, red, green, purple, orange, black) and points. Up to 4 houses. A visitor's cheer only adds points on their own screen.
  - **Public pages show only website content.** They never read student, guardian or attendance data. Drafts and anything from a switched-off school are hidden.
  - **Online admissions is deferred.** Paying for a form, registering a child and uploading a passport photo come later, as the PRD says: online forms in Phase 5 (FR-17.16) and payments in Phase 4 (FR-12.3). The Admissions page is information only for now.
  - **Stock photos:** free Unsplash photos are used only in design previews and in local demo content (`npm run demo:website`, laptop only, never online). They will be replaced by the school's own photos.
  - **Speed check with photos:** GitHub fills Samdeb's demo website with drawn test photos (nothing downloaded) before the speed check, so it measures a homepage full of real-sized photos.
    - Photos are served as AVIF where the browser supports it (about a third smaller), and hidden hero prints load after the page.
  - **Speed target for homepages full of photos (owner's decision, 24 October 2026):** a school homepage with photos needs Lighthouse Performance **80+ for now**, rising to **90+ in Stage 10** (MVP hardening). This changes point 4 of the design quality standard for that page only.
    - The main page, a school homepage without photos, and the gate screen (Stage 6) stay at **90+**.
    - Accessibility and Best Practices stay at 90+ everywhere.
    - Why: the homepage shows its first photo in about half a second, but Lighthouse's simulated slow phone counts all the app's built-in code as delaying that photo. Reaching 90 needs the moving parts rebuilt with much less code, planned for Stage 10.
  - **Samdeb's real details:** the school has its logo, motto and times. Invented demo content stays until the owner shares them before the pilot.
  - **No contact form** yet. Visitors call, email or WhatsApp the school, so no visitor data is collected.
- **24 October 2026, Stage 4 (students, parents and import):**
  - **Who sees students:**
    - The proprietor and school admins see their whole school.
    - A teacher sees only the students in the classes they lead, never parents' details.
    - A parent sees only their own children. A student sees only themselves.
    - Gate officers see nothing until their search arrives with the gate (Stage 6).
  - **Every look at a full student or parent record is written in the audit log** (CLAUDE.md rule 4), including opening the edit form. Lists and searches show only names, classes and admission numbers.
  - **Nothing is deleted** (FR-3.8). A student's status changes to graduated, withdrawn or transferred instead. A wrong parent link can be removed (logged); the parent's record stays.
  - **One parent record per phone number at a school**, so brothers and sisters share one parent. Adding a parent with a phone already on file links the existing parent.
  - **Consent (NDPA):** the admin records when and how each parent gave consent. Stage 7 will message only parents with consent recorded.
  - **Spreadsheet import:**
    - Excel (.xlsx) or CSV, up to 2,000 rows, one row per student with up to two parents.
    - The database checks every row first and saves all rows or none.
    - A matching admission number is reported, never overwritten.
    - One summary line goes in the audit log.
  - **Student photos are optional** and private, shown through 10-minute links only. Until the owner approves real photos in writing, demo data uses initials (rule 6).
  - **Parent and student logins** are given from their record by the proprietor or an admin:
    - A parent signs in with the phone number on their record. A student signs in with an email or phone the admin gives.
    - For now they see only names and classes. The portals come in Phase 2.
  - **Assumptions, confirmed by the owner's plan approval:**
    - Holidays and non-school days move to Stage 8, where absence alerts use them.
    - Class promotion (FR-3.7) and emergency contacts or pickup lists (FR-3.6) come later.
    - Student logins are given one by one; logins for whole class levels (FR-9.2) come with the student portal.
    - Gender is female or male.
- **27 October 2026, Stage 5 (ID cards):**
  - **The QR holds only a random token:** 24 characters from a 31-letter alphabet with no look-alikes (no O/0, I/1/L), drawn from the database's cryptographic generator with equal odds per letter (about 119 bits). It is unique across all schools. It never contains a student ID or school name.
  - **Tokens are never shown on screen.** They appear only inside the printed QR. Only the proprietor and school admins can make, block or print cards. Gate officers will check codes through the gate function in Stage 6, never by reading them.
  - **One working card per student.** Reissuing blocks the old card and makes the new one in the same step, with the reason kept (lost, damaged, stolen, other). A blocked card can never be switched back on, and cards are never deleted.
  - **Printing:**
    - A PDF made fresh on each download and never stored.
    - Two formats: A4 sheets of 10 (fronts, then backs arranged for two-sided printing, flipped on the long edge) or one card per page at ID-card size (85.6 x 54 mm) for plastic card printers.
    - Every print is in the audit log with how many cards and for which class or student.
  - **The card:**
    - Front: the school's colour band with logo and name, photo or initials, name, class, admission number, and a QR of about 1 mm per square.
    - Back: "If found, please return to" with the school name, address and phone, the school year, and "Show this card at the gate every day."
  - **Assumptions (in the approved plan):** the day pass (FR-4.5) comes with the gate in Stage 6; staff and RFID cards (FR-4.6, FR-4.7) come later; a student who leaves keeps their card record and the gate refuses them; cards don't expire each year.
  - **Accented names** print with plain letters on the card (Adébáyọ̀ becomes Adebayo), because the card font carries basic Latin letters only.
- **28 October 2026, design stage for the signed-in pages (owner approved):**
  - **A new stage between Stages 5 and 6.** The pages people use after signing in get the same design care as the public website. There are no new features and no changes to who can see what.
  - **The look: a mix chosen by the owner from three previews.**
    - From "Clear desk": the layout, calm white panels, the big brand-colour number tile, the activity timeline, and fast-to-scan lists.
    - From "Staff room": the school-colour side menu, Unbounded headings and numbers, handwritten touches (the greeting and a "To do today" note), house-colour stripes, and chunky buttons that lift when touched.
  - **Navigation:** a side menu on laptops, and a bottom bar on phones and tablets. Each role sees only its own places.
  - **A real home page for each role:** dashboard numbers and a to-do note for the proprietor and admins, a class summary for teachers, a card per child for parents, and the student's own card.
- **28 October 2026, the signed-in pages feel like an app: Option E (owner approved the direction):**
  - **Replaces the mix above.** The owner found the mix not premium enough ("a wall of text", awkward white space, underlined links) and chose Option E, "App", from a fifth preview.
  - **The look:**
    - A brand-colour header with a soft gradient and a house-colour stripe; white panels with rounded corners overlap it.
    - Lists are tappable rows with coloured icon tiles, not underlined links.
    - Long pages are split into tabs (a student's record: Details, Parents, ID card).
    - Forms for small jobs (add a parent, replace a card, consent) open in a sheet that slides up from the bottom.
    - "Saved" messages drop in from the top and fade.
  - **Navigation:**
    - **Phones:** a floating bottom bar (Home, Students, a round "+" to add a student, ID cards, More).
    - **Laptops:** a white side menu.
    - Teachers get Home and My class; parents and students have no bar.
  - **Home for admins:** students at school with a ring showing how many have cards, three number tiles, quick actions, "Needs attention" and recent activity (sign-ins left out). The numbers come from one new read-only, admins-only database function, `dashboard_summary()`, with its own database tests.
  - Every page keeps WCAG 2.2 AA, 48px targets and keyboard focus. Every animation switches off with "reduce motion".

- **2 November 2026, Stage 6 (gate check-in and check-out), built from the approved plan:**
  - **One database function decides every scan:** card not recognised (another school's card gets exactly the same answer), card disabled, day pass expired, student not active, already scanned (the school's repeat window, 30 seconds by default), already left (confirm re-entry), check-in or check-out, and late (first arrival after the late time only).
  - **Gate records are never changed or deleted.** A wrong entry is cancelled by a correction with a reason, shown crossed out and logged.
  - **Gate officers can't read any table directly.** They use only the gate functions, which give a student's name, class and photo, never the admission number or parents' details.
  - **Gate officers land on the gate after signing in (FR-5.1).** The proprietor and school admins can open it too; teachers, parents and students can't.
  - **In the audit log:** manual entries (with their reason), re-entries, corrections, early dismissals, day passes and school time changes. Ordinary scans are not logged there: the gate records are the record.
  - **Assumptions (owner to confirm):**
    - Other schools' demo times are 8:00 start, 8:15 late and 3:30 close, editable by admins.
    - One "Main gate" per device, renamed on the device.
    - A gate officer's phone signs out after 30 minutes without use.
  - **Day passes** use their own table (not a kind of ID card), so a student's real card keeps working. A pass works on its print day only.
  - **Kept for later:** authorised pickup lists (FR-5.12, with emergency contacts) and parent messages (Stage 7; the scan already leaves a slot for them and sends nothing).
  - **Samdeb's school day (owner, 2 November 2026):** assembly starts at 7:45 and school closes at 3:30. The gate uses start 7:45, late after 7:45 sharp (no grace minutes, confirmed by the owner) and close 3:30. Admins can change these on the School times page.
  - **Speed check:** the gate screen (signed in as a test gate officer) joins the Lighthouse check at 90+.

- **5 November 2026, owner's answers on the gate:**
  - **Samdeb's day:** late after 7:45; closes at 4:00 pm Monday to Thursday and **1:00 pm on Friday**. Schools may now set a separate Friday closing time.
  - **Gate devices:** any phone, tablet, or laptop with a USB scanner.
  - **Gate phones** sign out after 30 minutes without use (Wardwise's recommendation; the owner left it to us).
- **5 November 2026, Stage 7 (parent messages), built in PRACTICE MODE ONLY (CLAUDE.md rule 5):**
  - **No code can reach a real phone.** The only sender is a practice one. It "delivers" only to the clearly fake 0800 000 numbers, and `MESSAGING_MODE` must be `sandbox`, or nothing is sent. Real WhatsApp and SMS need the owner's written approval, the legal check, and a provider.
  - **Every scan queues its messages in the same step,** so the gate never waits. WhatsApp is tried first, then up to 3 tries in all, a little later each time, then an SMS takes its place.
  - **Only parents with consent recorded are messaged.** Others show as "Not sent: no consent recorded".
  - **Parents' choices:** the office can switch arrival or departure messages off for a parent. Absence alerts can't be switched off (safety).
  - **Absence alerts** are sent from Today at the gate, at most once a day per child. **Automatic sending at 9:00 comes in Stage 8, with the holiday calendar,** so no alert goes out on a holiday (Wardwise's recommendation, 5 November 2026).
  - **Monthly message limit: warnings only** (at 80% and 100%). Messages are never stopped, because parents rely on them to know their child is safe (Wardwise's recommendation, 5 November 2026).
  - **Wording:** each school can write its own, and it must name the child ({first_name}).
  - **Password reset by text:** a 6-digit code, kept only as a hash, that works for 10 minutes and can be tried 5 times; at most 3 codes an hour. Codes appear on screen only when `SHOW_PRACTICE_CODES=1` (local practice and tests, never a real deployment). Admins never see codes.
  - **Kept for later:** the scheduled job that sends retries every minute is switched on with hosting (Stage 10). Until then the sender runs after each scan, after absence alerts and password codes, and from "Send waiting messages".

- **9 November 2026, Stage 8 (attendance and reports), built from the approved plan:**
  - **Attendance is never typed in.** Each school day's mark (present, late, absent or excused, plus "left early") is worked out from the gate records, so reports always match the scans. Cancelled entries don't count; manual ones are shown.
  - **A school day** is a weekday inside a term that isn't a holiday or other day without school (added on the School calendar). If a school has no terms yet, every weekday counts.
  - **Excused absences** have a reason, shown in every report. Attaching a parent's note comes later.
  - **Reports** by whole school, class or student and date range, with Excel and PDF downloads (every download logged). The whole school is shown class by class; the repeat list shows the top 10.
  - **Teachers** see reports for their own class only.
  - **Repeat late-comers and absentees:** 3 or more times in the last 4 school weeks (assumed; owner to confirm).
  - **Automatic absence alerts:** a school can switch them on, at a time it chooses (9:00 by default). They go out once a day, on school days only, in practice mode. Samdeb's demo has them on at 9:00 (assumed; owner to confirm).
  - **Demo term dates** stay until Samdeb's real terms and holidays are known.
  - **Kept for later:** class-period attendance by teachers (FR-7.6), report cards using these totals (FR-11.4).

- **11 November 2026, Stage 9 (Today dashboard and settings), built from the approved plan:**
  - **The admin's home is the live Today dashboard** (FR-14.1): in school, gone home, late, not in yet, parent messages that failed today, absence alert status, the last scan and manual entries, and the 4-week attendance trend. It refreshes itself every 30 seconds while open and in view. On days without school it says so. *Assumed: home becomes the dashboard; Today at the gate keeps the full lists.*
  - **A message counts as failed** for the office only when nothing reached the parent (a WhatsApp failure whose SMS got through is not a failure).
  - **One Settings page** lists every school setting with its current value: times, terms and holidays, year and classes, message wording, limit and automatic alerts, and branding. School times, Calendar and Message wording moved under Settings in the menu.
  - **Branding:** the school's name, short name and colour stay set by Wardwise in the owner console; schools change their own logo. *Assumed; owner to confirm.*
  - **Exports** (FR-14.3): the student list (with main parent, phone and consent) and each of Today's lists, as Excel. Every download is logged.
  - **Parents** see each child's status today ("In school since 7:42 am", "Went home at 3:34 pm", "Not in yet today", "No school today").
  - **Owner console usage:** students, working cards, scans and messages this month, and staff accounts, as counts only. Each look is in the console log.
  - **The dashboard is for the proprietor and admins.**
- **11 November 2026, owner's answers on Stage 9:**
  - **The admin's home stays the live Today dashboard**, with Today at the gate for the full lists.
  - **The proprietor can change the school's name** (and its short name, which starts every parent message) from Settings. The colour and the web address stay set by Wardwise. Each change is in the audit log with the old name. School admins can't change the name.
  - **Teachers get a small live view of their own class** on their home page: in school, late, not in yet, gone home, and the names of those not in yet. Never another class.
- **13 November 2026, Stage 10 (MVP hardening), built from the approved plan:**
  - **The PRD acceptance checklist** (section 18) is in `docs/ACCEPTANCE.md`. Each criterion points to the automated tests that prove it, and GitHub runs them on every push.
  - **The morning rush:**
    - A browser test puts 100 students through one gate on a 360px phone (`e2e/queue.spec.ts`). It checks each is confirmed within 2 seconds, all inside 10 minutes, exactly one arrival each, and a practice message for every parent. On this laptop: 58 seconds in total, typical scan 0.2 s, slowest 1.5 s.
    - A load test puts 1,000 students through 3 gates at once (`npm run test:load`). On this laptop: 45 seconds, typical scan 0.1 s, slowest 0.7 s, none lost or doubled.
    - The human queue test with real gate officers ("without confusion") is done at the pilot, with `docs/QUEUE-TEST.md`.
  - **Speed:** the school homepage with photos now needs Lighthouse Performance **90+**, like every other page (owner's decision, 24 October 2026). GitHub already scored it 91 to 93 on every recent run, so no rebuild was needed.
  - **Two-step verification for proprietors and school admins** (moved here from Stage 2):
    - After the password, they enter a 6-digit code from a free authenticator app (for example Google Authenticator). *Assumed an app, not text messages: texts cost money and real SMS is switched off.*
    - It's set up at their first sign-in with a QR code. 10 single-use backup codes are shown once, and new ones can be made from Settings.
    - **The database enforces it:** until the second step is passed, a proprietor or admin gets nothing of the school's (every access rule goes through `my_membership()`).
    - A lost phone: a backup code removes the old authenticator so a new one can be set up, with at most 5 wrong codes an hour. Without codes, the proprietor resets a school admin's two-step from People, and the Wardwise platform owner resets a proprietor's from the console. Every step is in the audit log.
    - Teachers, gate officers, parents and students are unchanged.
    - Authenticator codes are free on every Supabase plan.
  - **Health check:** `/api/health` on the main address says only whether the database answers, for uptime monitoring.
  - **Backups:** the restore drill (`npm run test:restore`) copies the whole database out, restores it into an empty one and checks every table and its row-level security. First run, 13 November 2026: all 26 tables (1,931 rows) matched.
  - **Online demo:** the steps are in `docs/ONLINE-DEMO.md`. It waits for the owner's answers on the web address and the cost. On the free plans, the message sender runs every minute from the database's own timer (pg_cron and pg_net), because Vercel's free plan allows only a daily timer.
  - **Security review** of access control and separation (PRD 18):
    - Every table has `school_id` and row-level security, and the guard tests prove it.
    - The new two-step functions refuse other schools and other roles (pgTAP `13_two_step`).
    - The messages sender needs its secret.
    - No school data is reachable before two-step.
- **13 November 2026, owner's answers on Stage 10 (hosting):**
  - **The online demo goes on free hosting now:** Vercel (free plan) for the app and Supabase (free plan, London) for the database. The owner creates both accounts; Claude guides each step.
  - **Wardwise keeps running locally on the laptop too.** Both use demo data and practice messaging only.
  - **Our own web address comes later:** the owner plans to buy wardwise.ng when it's available. Until then the demo uses free `.vercel.app` addresses: one each for the main page, the owner console and each demo school, because free `.vercel.app` addresses can't have school subdomains.
  - Free plans have no daily backups, so the demo holds demo data only. Paid plans are decided before the pilot.

- **22 November 2026, Stage 10b (Wardwise's own front page), approved plan:**
  - **The main address presents Wardwise as a full school management system:** *"From the school gate to the report card."* It walks through a school day in Wardwise, lists everything a school runs, says why it's made for Nigerian schools and how children's data is kept safe, and ends with a WhatsApp contact.
  - **Honesty labels:** every part is marked **Available now** (what the demo shows today) or **Coming soon** (only what the PRD plans for a later phase: class attendance, the timetable, announcements, parent-teacher messages, results and report cards, fees). The owner left this balance to Claude: the coming parts get equal space, clearly labelled.
  - **The look (creative reset the same day, at the owner's request for an immersive, 3D, premium experience):**
    - **Colours:** charcoal `#16181C` and warm ivory `#F6F1E7` rooms, stone neutrals, a new **Wardwise green** (`#3CCF7E` glow, `#1A6F47` on light) used only as an accent, and warm yellow `#F5B700` only for the main button.
    - **Opening:** an oversized headline with Wardwise drawn as objects floating in a dark, lit 3D space: the live dashboard, an ID card being scanned, the parent's WhatsApp, a report card (marked Coming soon) and status chips. Real CSS 3D (perspective, layers, shadows, light). It turns towards a mouse on hover.
    - **Sections:** a scroll story at the gate (card scanned, checked in, Mum told), the school day as a sideways sequence of tilted tiles (solid for available now, dashed for coming soon), the areas as one big typographic list, each school's data as sealed glass layers, and a fan of ID cards beside the closing ask. Much less text.
    - **No Three.js and no browser code** (owner's brief allowed it only if justified): the page must stay fast on low-cost phones. Scroll effects use the browser's own scroll timelines; older browsers show everything, still. "Reduce motion" stills it all.
    - The brief mentioned WordPress; Wardwise is built with Next.js, so the page was built there.
    - Earlier looks (indigo register, Lagos yellow) are dropped.
  - **Photography (23 November 2026, owner's request):** 7 Pexels photos (free licence; credits in `src/app/front/photos/CREDITS.md`), chosen to show Nigerian secondary school life, each worked into the 3D design rather than dropped in as a box:
    - **Opening:** a classroom behind the floating objects, softened (blur built into the file) and darkened.
    - **Gate story:** a mother and daughter, who appear behind the phone at "Mum gets a WhatsApp".
    - **School day:** a full-width lesson photo, with the section heading rising out of its shadow.
    - **Everything your school runs:** a teacher with students and a proprietor at her laptop, with a report card and a live chip floating between them.
    - **Kept safe:** students arriving, sealed in the top "Your school" glass layer.
    - **Closing:** laughing classmates behind the fan of ID cards.
    - The app serves AVIF or WebP at the right size for each screen. Photos below the opening load as you scroll.
    - **For speed:** the opening photo isn't given top priority, there are no blurred placeholders, and the handwriting font is no longer used on this page. Sections are never hidden before they scroll into view.
    - **Open item before wardwise.ng goes public:** Pexels doesn't promise model releases for the people shown, including children. Confirm releases or replace them with photos taken with written consent (NDPA 2023).
- **24 November 2026, Wardwise goes online:**
  - The Vercel project is called **wardwise** (the owner wants a live website, not a "demo" site), at `wardwise-ten.vercel.app` until wardwise.ng is bought. It's connected to the London Supabase project through Vercel's Supabase connection.
  - The website itself is live. School data stays sample data and messages stay practice only until Stage 11 (legal check, written consent, paid plan with backups).
  - **Stage 10b approved by the owner the same day.**
- **24 November 2026, Stage 10c plan (handing Samdeb its own real Wardwise), approved by the owner:**
  - **Revised the same day, after talking it through with the owner:**
    - **No self sign-up, join links or invitation emails.** Accounts stay as built in Stage 2: the owner creates a school's proprietor; the proprietor and admins add staff and choose their job; Wardwise makes a temporary password shown once, and the person chooses their own at first sign-in.
    - **Staff photos:** each staff member adds their own photo at first sign-in (camera or gallery), with "Skip for now" and a reminder; an admin can replace it. Private to the school.
    - **Parent alerts: push notifications first** (free; the parent allows them once on their phone), SMS as the backup before all parents rely on it, WhatsApp when the owner has the API. This replaces "WhatsApp first". In the demo, alerts go only to the owner's own phone.
    - **Staff records** (certificates, qualifications) come later as their own feature: proprietor and admin only, every view logged, deleted when staff leave.
    - **The signed-in pages get a redesign with depth**, the owner choosing from 2–3 designs first.
  - **Order:** (1) online addresses; (2) sample school data online; (3) staff photo at first sign-in; (4) push notifications; (5) redesign of the signed-in pages; (6) demo rehearsal. After Samdeb says yes: their photos and logo; hand over (clear Samdeb's sample data, create the real proprietor); wardwise.ng and a real email sender; the Stage 11 checklist.
  - **Claude's advice, noted by the owner:** buy wardwise.ng before the demo if possible, and start Samdeb's consent and the legal check now.
  - **Before real Samdeb people use it:** Samdeb's written consent, the London data legal check, a paid Supabase plan with daily backups, and the owner's written approval to contact real parents.
  - **10c-3, staff photos (built 25 November 2026):**
    - Right after choosing their first password, staff (proprietor, admins, teachers, gate officers) see **"Add your photo"**: take one with the front camera or choose from the gallery, see it, save. **Skip for now** goes home. Parents and students are not asked.
    - Until they have a photo, the home page shows an "Add your photo" card. Their name in the laptop menu opens their photo page any time. Gate officers' home is the scanner, so they are asked at first sign-in only (or the admin adds it).
    - The proprietor and admins see photos in People and can change (back camera) or remove the photo of anyone they manage.
    - **Who sees a staff photo:** the person and their school's proprietor and admins only (*assumption, owner may change*). Private storage per school and per person; every change is in the audit log.
  - **10c-4, push alerts for parents (built 25 November 2026):**
    - On their home page a parent taps **Turn on alerts** and allows notifications once; gate and absence alerts then arrive on that phone as notifications, free. **Send a test alert** and **Turn off** are there too. Up to 5 phones per parent.
    - **Order:** a parent who turned alerts on gets a push; if no phone takes it, an SMS goes at once (no retries for push). Parents who haven't keep practice WhatsApp, then SMS. Consent and the parent's arrival and departure choices still apply.
    - **iPhone:** Apple only allows alerts after Wardwise is added to the home screen; the card says how. Blocked phones get plain steps.
    - **Still practice only (rule 5):** a real push is sent only to parents with practice numbers (0800 000 ...), so in the demo only the owner's own phone. Automated tests use pretend phones and never reach the internet.
    - Pushes are free, so they **don't count against the monthly message limit**. Push services don't confirm delivery, so a push shows as **Sent**, not Delivered.
    - Turning alerts on and off is in the activity log. The phones' push addresses are visible only to that parent (and the server's sender).
    - The push keys live in `.env.local` and Vercel, never in Git (`npm run push:keys` makes the online ones). The app now has proper Wardwise icons for "Add to home screen".
  - **27 November 2026, step 9: photos by parents (built):**
    - **The parent's own photo:** on their new **My profile** page, or by tapping the photo beside their greeting. Same picker as staff photos. The school's staff see it; other parents don't (*assumed*).
    - **The banner:**
      - Any wide picture behind the parent's greeting; only they see it.
      - It's darkened enough that white words stay readable even over a pure white picture; the colour check proves it.
      - **Remove** goes back to the school colour.
    - **Children's photos:**
      - The parent ticks "I agree the school may use this photo on Wardwise and on {child}'s ID card", then takes or chooses one.
      - It waits for the school: **Photos to approve** (Students, and Needs attention on the office home) shows the current and new photo side by side.
      - **Approve** makes it the child's photo everywhere, ID cards included.
      - **Not suitable** needs a short reason, which the parent sees, and the photo is deleted.
      - One photo waits per child; a new one replaces it. Every step is logged.
    - **Where photos show:** the parent's photo beside their greeting and in the side menu; children's approved photos on the wallet cards. *Not done yet:* the parent's photo inside chats.
    - **No sample photos:** demo photos are only ever made-up pictures uploaded during the demo (rule 6).
  - **27 November 2026, the score sheet redesigned (owner: "how will I know they're all done? Where is the button?"):**
    - **A progress bar at the top:** "3 of 5 pupils done", where done means CA and exam are both saved. It turns green with "All done" when every pupil is in.
    - **Each pupil shows a status:** Not started, Needs exam, Needs CA, Not saved yet, Check this (in red, with the reason), or Done ✓.
    - **One big Save button** stays at the bottom of the screen and says what it will do: "Save 2 pupils". It replaces the earlier save-when-you-move-on and the small text link. Scores over the maximum must be fixed before saving.
    - Leaving the page with unsaved scores asks first.
  - **27 November 2026, step 8: academics and results (owner's answers the same day; built):**
    - **Scores:** CA out of 40 plus exam out of 60. **Grades:** WAEC A1 to F9 for everyone, with remarks Excellent to Fail. Each school can change the split and the bands (Settings, Grading).
    - **Who enters what:**
      - Subject teachers enter scores only for their own subject in their own classes (from step 6), on a phone, saved as they go.
      - The class teacher writes the comment and the **recommendation**. Wardwise suggests both from the scores: praise, the subjects below 50 that need help, and in third term "Promoted to JSS 2" or "Advised to repeat the class" below an average of 40. The teacher edits them.
      - The proprietor or an admin writes the principal's comment.
    - **Publishing:**
      - The proprietor or an admin publishes a class or the whole school.
      - The student and their parents see the result at the same moment, and parents with alerts on get "Samdeb: Ifeoma's First term result is ready" (push only, never SMS).
      - Publishing is logged. After publishing, only the proprietor or an admin can correct a score, and each correction is logged.
    - **The result shows:**
      - each subject's CA, exam, total, grade, remark and position (equal totals share a place);
      - the average, position in class, attendance from the gate records, comments and recommendation, and the next term's start date;
      - an A4 PDF in the school's colours with logo and motto.
    - **Before publishing:** parents and students see CA scores only (*assumed; the school can switch this off*), never the exam.
    - **A subject teacher sees pupils' names only on their score sheet**, not the pupils' records, unless they lead the class.
    - **Sample data** (`npm run demo:results`): invented First term scores for the sample families' classes, all published except the youngest child's class, which waits for its Mathematics exam scores, so the demo can show a teacher entering them and the proprietor publishing.
  - **27 November 2026, ID card designs (owner, for later):**
    - Today's card (Stage 5) carries the school's name in its colour, the student's photo or initials, name, class, admission number and the QR code, with return details on the back.
    - **The owner wants schools to choose how their card looks:** a gallery of beautiful ready-made designs (different layouts, the school's colours, logo and motto), with a preview of the school's own students before printing, and later perhaps a simple editor for the school's own template.
    - **Fixed in every design:** the QR code's size and quiet space (so the gate scanner always reads it), readable text, and nothing private beyond what the card already shows.
    - **When (owner, same day): before the Samdeb demo.** New order: (8) academics and results; (9) photos by parents (their own photo, banner, children's photos); **(10) ID card designs**, after photos so the designs can show them; (11) demo rehearsal. The owner first chooses from 3–4 card designs, as with look D.
    - **30 November 2026, the owner chose all four designs** from the preview: **Classic band** (the default, so nothing changes until a school chooses), **Portrait** (upright, 54 × 85.6 mm, 9 to an A4 sheet), **Crest** (the school colour all over, the QR on a white tile) and **House stripes** (the school's house colours down the side). Built in step 10:
      - Each school picks one in **Settings → ID card design** (proprietor or an admin only), shown with one of its own students. The change is logged. It is stored on the school (`card_design`), so there's no new table.
      - Every card and day pass prints in the chosen design. Day passes are still drawn dark, never in the school colour.
      - **The house stripes use the houses on the school's website** when it has two or more; otherwise the school colour with gold, blue and red. The motto also comes from the website.
      - **Fixed in every design and checked by tests:** the QR is at least 20 mm with its white border and scans back to the card's own code; nothing important within 1.5 mm of the cut edge; text at least 6 pt; no text overlapping. Long names wrap (double-barrelled names break at the hyphen), then end with "…".
      - Cards already printed keep working whatever the design.
  - **30 November and 1 December 2026, step 11: demo rehearsal (owner):**
    - **Devices for the demo:** a laptop on the big screen (proprietor, plus a private window for the teacher), phone 1 as the gate, phone 2 as the parent. The run-sheet is a private page: https://claude.ai/artifact/PzQygJzomEzAgPBQJmTUnR (no passwords in it).
    - **Invented past gate scans** (`npm run demo:attendance`): three weeks of past school days, or back to the school's first practice scan if earlier, so there are no gaps. Today is left empty for the live scan. No messages are sent for them.
    - **Reset for demo morning** (`npm run demo:reset`): JSS 3A goes back to unpublished with its Mathematics exam scores and comments empty, the sample chat starts afresh, and photos sent by the sample parents and not approved are removed. **Gate scans and sent messages are never deleted** (they're the school's records), so rehearsals happen at least a day before the demo.
    - **Found in rehearsal and fixed:**
      - The score sheet showed "F9" beside every pupil still waiting for an exam score. A grade now shows only when CA and exam are both in; until then it says "So far".
      - **Parents can now see their child's attendance this term** on the child's page (owner, 1 December 2026): days in, days late, days absent, and the last ten school days with arrival and home times. Same rules as the office's reports. **Days before the school's first gate scan don't count as absences**, so a school that starts mid-term isn't shown as full of absences.
    - **Photos in Chats** (left over from step 9): approved, built separately.
    - `npm run rehearse` runs the parent, teacher, gate and website parts of the story on the laptop with screenshots. The proprietor parts need the authenticator code, so they're rehearsed by hand.
  - **27 November 2026, what parents will see next (owner):**
    - **Step 8, grades and results:** a parent taps a child to see their academics (scores by subject through the term). When the school publishes the term's results, the same results appear on the student's own portal and on the parent's, together, with a push alert "Results are ready". Nothing shows before the school publishes.
    - **Step 9, photos:** the parent adds their own profile photo and a banner picture on their portal, and their children's photos (the school approves a child's photo before it shows).
  - **27 November 2026, step 7: parent messages, called "Chats" (owner's answers the same day; built):**
    - **Who can write to whom:**
      - A parent writes to their child's class teacher, their child's subject teachers (from step 6) and the school office (proprietor and admins).
      - A teacher writes to the families of children they lead or teach.
      - The proprietor and admins can write to any family.
      - Both sides can start a chat. Only current-year classes count.
    - **Text only**, up to 2,000 characters, with at most 30 messages in 10 minutes per person.
    - **Called "Chats"** so it isn't mixed up with **Messages**, the office's log of gate alerts.
    - **Child safety:**
      - The proprietor and admins can open any chat under **All conversations**. That list shows who and when, not the words.
      - Opening a chat shows it read-only and is logged ("X read the chat between A and B").
      - Everyone is told on screen: "The school can read chats to keep children safe."
    - **Alerts:**
      - When staff write, the family's phones with alerts on get a push saying who wrote, never the words: "Samdeb: New message from Mrs Bello."
      - It goes only to parents with consent recorded, never by SMS, and is still practice only.
      - Staff see an unread count in their menu.
    - **Parents get a bottom bar** (Home, Chats) and a Chats card on their home. Teachers get Chats in their bar.
    - **Sample data** (`npm run demo:chats`): each sample parent login gets a short invented chat with the sample Mathematics teacher, who also teaches Mathematics in their children's classes.
  - **26 November 2026, step 6: staff profiles (built; plan approved by the owner):**
    - **Subjects:** each school keeps its own list (Settings → Subjects). It can start from the usual Nigerian JSS and SSS subjects, then add, rename or remove. Removing a subject takes it away from whoever taught it, after a warning.
    - **Who teaches what:** on a staff member's profile (People), the proprietor or an admin gives them subjects, each with the classes of this school year where they teach it ("Mathematics: JSS 1A, JSS 1B"). Any number. Teachers can't give themselves subjects. An admin can't change the proprietor's profile.
    - **Teachers see their own:** "You teach" on their home, and a new **My profile** page (photo, class teacher of, subjects). Parents, students and gate officers see none of it yet; step 7 decides what parents see.
    - **Certificates and qualifications** (degree, teaching certificate such as TRCN, NCE or PGDE, or other), with a photo or PDF up to 5 MB, stored privately:
      - only the proprietor and admins, on a separate Certificates page;
      - opening that page is logged ("looked at X's certificates"), and so is opening each document ("opened X's certificate");
      - documents open through a two-minute private link.
    - **When someone leaves:** nothing is deleted automatically, because a switched-off account can be switched back on. *Assumed.* Once an account is switched off, the Certificates page offers **Delete their records**, and the office home's "Needs attention" reminds the office until it's done. Deleting is refused while the account is still on.
    - **Sample data** (`npm run demo:profiles`): the sample schools get the subject list, and the sample teacher teaches Mathematics (JSS 1A, JSS 1B, JSS 2A) and Basic Science (JSS 1A). There's one invented certificate whose PDF says "SAMPLE ONLY".
    - **Found and fixed on the way:** on phones, pages with a back link showed two back buttons, and the gate screen showed its laptop-only "Today" button.
  - **25 November 2026, step 5: the signed-in pages get look D, "Bold calm" (owner chose it from four previews):**
    - **Previews:** A "Lit layers", B "Bold blocks", C "Calm premium". The owner asked for a mix of B and C, which became D. The owner chose D.
    - **From B:** a bold school-colour block at the top with a gold circle and a blue tile, big Bricolage Grotesque headings and numbers, a gold main button and "+", and coloured number tiles.
    - **From C:** a bright, calm stone background, generous space, and soft deep shadows instead of outlines. On phones, the children's cards stack like bank cards in a wallet ("Show all three"); on laptops they sit side by side.
    - **Replaces Option E's look**; its structure stays (side menu on laptops, bottom bar on phones, rows, tabs, sheets, toasts). The gate result states are unchanged.
    - **Parent's photo, banner and children's photos (owner, same day):** the parent home leaves room for the parent's own photo, a banner picture behind the greeting, and a photo on each child's card. Uploading comes in step 9. Until then, initials and the school colour show.
    - **The children's records stay the school's:** the school adds students and links parents (Stage 4). Parents can't add or change a child's record.
  - **25 November 2026, the parent area comes before the Samdeb demo (owner):**
    - After trying push alerts online (they work on the owner's Android phone), the owner found the parent's home too bare and asked for the parent area **before the demo**, not in Phase 2 as the PRD planned.
    - **Three parts:**
      - **Messages:** parents message their child's teachers and the proprietor directly, and get replies (PRD 6.17, brought forward).
      - **Grades:** a parent taps a child to see that child's scores and results. This needs the school's subjects, terms and score entry by teachers first.
      - **Children's photos by parents (new, not in the PRD):** a parent can add their child's photo. *Assumed for NDPA: the school approves each photo before it shows, only the child's own parents and the school's staff see it, every view is logged, and the demo uses invented pictures only.*
    - **Fixes from the owner's screenshots, in step 5:** the Gate alerts card moves to the top of the parent's home, and "Your children" becomes readable on the green band.
    - **New order:** (5) redesign of the signed-in pages; (6) staff profiles (teachers' classes and subjects, which messages and grades rely on); **(7) parent messages; (8) grades; (9) children's photos by parents**, all in the new design; (10) demo rehearsal. Each is planned and approved one at a time.
  - **25 November 2026, staff profiles added to the plan (owner):**
    - Each staff member gets a **profile**: photo, the classes they look after (class teacher, already recorded) and **the subjects they teach**, as many as needed, for example "Mathematics: JSS 1A, JSS 1B". No class or subject: that line is not shown.
    - **The proprietor or an admin assigns classes and subjects**; teachers cannot give themselves subjects. The school keeps its own subject list.
    - **Certificates and qualifications** (the staff records above) are part of the profile: proprietor and admins only, every view logged, deleted when staff leave.
    - Later, academics (scores, report cards) will use these assignments, so a teacher works only with their own classes and subjects.
    - **New order:** (4) push notifications; (5) redesign of the signed-in pages; **(6) staff profiles**, built in the new design; (7) demo rehearsal.
  - **10c-2, the sample Samdeb online (owner's answers the same day):**
    - **Only Samdeb goes online** as a sample school. Echelon, a future customer, stays on the laptop.
    - **The free stock photos may be used online** on Samdeb's sample website until Samdeb sends its own (this changes "laptop only" from 24 October 2026).
    - The setup scripts take `--online`: only our own Supabase project, only Samdeb, settings from `.env.online.local` (never in Git), and a typed "samdeb" to confirm. Online sample passwords are longer and kept in `demo-accounts.online.local.md` (never in Git).
    - **The owner adds each school in the console** ("Add a school"), online as for real schools later.
    - **Permissions written down explicitly** (`20261124090000_explicit_grants.sql`): new Supabase projects no longer give tables and functions to the app's roles automatically, so online nobody could read anything. The update gives each role exactly what it has on the laptop (all 375 rights compared, identical); row-level security is unchanged.
    - **The practice message sender runs every minute online** from Supabase's timer, with its secret in Vercel and Supabase Vault (never in Git). Messages stay practice only.
    - **The plan to show Samdeb, then hand over:** the sample students, parents, cards and staff are removed; the real proprietor is created in the console; the school fills in its own data through Wardwise (People, Students import, Cards, Website) or sends it to be loaded.
  - **10c-1, online addresses:** a new setting `SITE_ADDRESSES` gives the console and each school a whole address of its own on free hosting (for example `console=wardwise-console.vercel.app, samdeb=samdeb-wardwise.vercel.app`). The address still only chooses which pages to show; what data anyone sees is still decided by their account on the server. Empty on the laptop and on wardwise.ng.
  - **Contact is by WhatsApp.** The owner's number comes from the `WARDWISE_WHATSAPP` setting, never the code, and the button is hidden until it's set. GitHub's tests use the made-up number 234 800 000 0000.
  - **No prices, sign-up or payments yet** (the "Later" row).
- **22 November 2026, security update:** Next.js 16.4.3 to **16.4.6**. 16.4.3 had 7 known security problems, including cached pages leaking between different addresses, and each school has its own address. `npm audit` now finds no problems.

- **17 December 2026, Wardwise front page in depth (owner):**
  - The owner asked for "more layers and depth", so that it looks "like people can actually live inside" it, and chose to improve **only the Wardwise front page**; the Samdeb school site stays as it is. The concept was approved on the design canvas before building.
  - **New:**
    - a top bar ("How it works", "What it does", "Safety", "See a demo school");
    - a fuller opening line saying what Wardwise does;
    - an opening scene that turns gently with a laptop mouse (still on phones and with "reduce motion");
    - a section "Everyone in the school has their own Wardwise", with the six roles drawn as hanging ID badges;
    - "Made for Nigerian schools" as raised tiles.
  - **Honest labels updated:**
    - **results and report cards**, **parent-teacher chats**, **Communication** and **Academics** are now "Available now", as these were built in Stage 10c;
    - class attendance, the timetable and fees stay "Coming soon";
    - the absence alert moment shows 11:00.
  - Phones still get almost no script: the only browser code is the small mouse tilt.

## Completed work (reference)

- Stage 1 (approved): design system: https://claude.ai/artifact/Pn7z4sGkX5hWT2NBae1Ukk
- Stage 2 (approved): clickable prototypes, Echelon https://claude.ai/artifact/7Y6H8uru6ckXSkYPGVCPuW and Samdeb https://claude.ai/artifact/7vR9z8tBFQVdoPTqxrmfkx
- Stage 3 (approved, now to adapt for multi-school): architecture document https://claude.ai/artifact/G4YCErkzxgwAwEQ6aYxkzm and `reference/schema-single-school.sql`
- An earlier Google AI Studio version (reference for ideas only; do not reuse its login, data or token code).

## Open items

1. **Legal:** a Nigerian lawyer to confirm that London data storage is acceptable under the NDPA 2023, plus a data processing agreement with each school and the terms of service.
2. **Name checks:** wardwise.ng or .com.ng domain, CAC business name, trademark, social handles.
3. **Samdeb details:** exact logo, gold accent, real address and motto. (Times confirmed on 2 November 2026: 7:45 sharp and 3:30.)
4. **Accounts:** GitHub (now); Supabase and Vercel (by Stage 10).
