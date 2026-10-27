# Wardwise: multi-school data model

This is the database design for many schools on one platform (PRD v1.2). It adapts `docs/reference/schema-single-school.sql`, which was written for one school per database.

**Status:** Stage 1 built the **platform** part (section 1). Stage 2 built `school_member`, `audit_log` and the "who is asking?" helpers (section 2). Each other school table in section 3 is built in the stage listed next to it, following these rules. Change this file when a stage changes the design.

## The rules every table follows

1. **Two areas.**
   - `platform` holds what sits above schools: the list of schools, the platform owner and the console log. The browser can't reach it. It's only used through checked functions.
   - `public` holds school data. Every table there has `school_id uuid not null` referencing `platform.schools(id)`.
2. **A person's school comes from the server.** The `school_member` table (Stage 2) records which school each account belongs to. Access rules read it through `my_school_id()`, never from anything the browser sends. Each account belongs to **exactly one** school (`unique (user_id)`), so there is no switching (DECISIONS v1.2 item 3).
3. **Every access rule checks the school first**, then the role:
   `using (school_id = my_school_id() and <role rule>)`.
4. **Links can't cross schools.** Every school table has `unique (school_id, id)`, and every link between school tables uses both columns:
   `foreign key (school_id, student_id) references student (school_id, id)`.
   So the database itself refuses, for example, a Samdeb guardian linked to an Echelon student.
5. **Nothing important is deleted.** Students, guardians and schools are archived or disabled. Attendance events and audit logs are add-only, and corrections are new rows.
6. **The guard tests** (`supabase/tests/00_guard_school_separation.test.sql`) fail if any `public` table lacks `school_id uuid not null`, row-level security or an access policy, or if the `platform` area becomes reachable from the browser.

## 1. Platform area (built in Stage 1)

| Table | What it holds |
| --- | --- |
| `platform.schools` | Name, short name, web address (`subdomain`, unique and unchangeable), brand and tint colours (readability checked), logo, address, time zone, start/late/close times (empty until confirmed), duplicate-scan window, absence-alert time and auto-send, message budget, status (active or disabled). Can't be deleted. |
| `platform.owners` | The platform owner account(s). |
| `platform.audit_log` | The console log: who, what, which school, when. Add-only. |

**Checked functions:**
- `school_public(subdomain)`: public details of an active school. Anyone may call it.
- `console_*`: owner only. Each one logs what it does.
- `platform_register_owner`: server secret key only.

**Later:** when the owner console needs to look inside a school's data (support), it will do so only through `console_*` functions that write a log row for every view. Schools are told about this in writing (DECISIONS v1.2 item 4).

## 2. Who is asking? (built in Stage 2)

As built (`supabase/migrations/20261024090000_accounts.sql`), in short:

```sql
create table school_member (
  school_id    uuid not null references platform.schools (id),
  user_id      uuid not null unique references auth.users (id),  -- one school per account
  role         user_role not null,      -- proprietor, school_admin, teacher, gate_officer, parent, student
  status       account_status not null default 'active',
  full_name    text not null,
  guardian_id  uuid,                    -- parent accounts:  (school_id, guardian_id) -> guardian
  student_id   uuid,                    -- student accounts: (school_id, student_id)  -> student
  must_change_password boolean not null default true,
  primary key (school_id, user_id)
);

-- security definer, search_path = '':
my_school_id()     -- school_id of the signed-in, active member; null otherwise
my_role()          -- their role
is_school_admin()  -- my_role() in ('proprietor', 'school_admin')
can_manage_role()  -- proprietor: admins and staff; school admin: staff (parents and students from Stage 4)
```

- **One active proprietor per school** (a unique index), set only by `console_set_proprietor`.
- **Changes to people only through checked functions** (`people_add`, `people_set_role`, `people_set_status`, `people_prepare_temporary_password`). Each checks the actor and target are at the same school, writes an audit row, and refuses changes to your own account.
- **Separation matrix** (`supabase/tests/02_separation_matrix.test.sql`): for every school table, found automatically, and every role plus "not signed in", proves nobody can read, change, delete or move the other school's rows. New tables must add test rows there, or the test fails.

Role names follow the PRD's six roles. "Super admin" becomes **proprietor**, one per school (DECISIONS v1.2 item 5). The platform owner is **not** a school member.

## 3. School tables (each built in its stage)

Changes from the one-school reference are in **bold**.

| Table | Stage | Notes |
| --- | --- | --- |
| `school_member` | 2 (built) | See above. **Replaces `app_user`.** |
| `audit_log` | 2 (built) | Per school, add-only. **Has `school_id`.** Records sensitive actions and every view of sensitive records (CLAUDE.md rule 4). |
| `website_settings` | 3 (built) | One row per school: motto, welcome, contact details, socials, and the homepage sections (prints, day, houses, life, quotes) as checked lists. **Public read** for active schools. |
| `website_page` | 3 (built) | About and Admissions text. **Public read.** |
| `news_post` | 3 (built) | Draft or published. Visitors see published posts only. A photo needs a description. **Public read (published).** |
| `gallery_photo` | 3 (built) | Caption and order. **Public read.** |
| `academic_year`, `term` | 4 (built) | One current year per school; terms 1 to 3. |
| `non_school_day` | 8 | **`unique (school_id, day)`**. Moved to Stage 8, where absence alerts use it. |
| `class` | 4 (built) | **`unique (academic_year_id, level, arm)`**. Class teacher links via `(school_id, class_teacher_id)` → `school_member`. |
| `student` | 4 (built) | **Admission number unique within a school**, whatever the capitals. Status changes, never deleted. Photo in private storage. |
| `guardian` | 4 (built) | Phone required and **unique within a school** (one parent record shared by siblings). Consent date and method (NDPA). |
| `student_guardian` | 4 (built) | **Both links include `school_id`**, so a student and guardian from different schools can't be linked. One main contact per student. |
| `card_token` | 5 (built) | 24 random characters (31-letter alphabet, no look-alikes) from `gen_random_bytes`, **unique across the whole platform**. Blocked at once on reissue, never unblocked or deleted. One active card per student. Admins only; the token is never shown on screen. |
| `attendance_event` | 6 | Add-only. Corrections point at the event they replace. Manual entries need a reason. |
| `early_dismissal`, `excused_absence` | 6, 8 | As in the reference, with composite links. |
| `message_template`, `message` | 7 | **`unique (school_id, key, channel)`**. `message` is the send queue. |
| `daily_attendance` (view) | 8 | Calculated from events, never typed in. **Uses each school's own time zone.** |

### Website tables (Stage 3)

- Built in `supabase/migrations/20261024120000_website.sql`.
- Only the school's proprietor and admins can change them. Every change writes an audit row.
- They are marked `wardwise:public-read`, because a school's website is public. The separation matrix still proves nobody can **change** another school's rows. Editor screens must always filter by the signed-in person's own school, since reading is open.
- Photos live in the `school-website` storage bucket, in a folder named after the school id. Access rules let a school write only in its own folder. `website_note_upload` records the permission tick.

### Student tables (Stage 4)

- Built in `supabase/migrations/20261025090000_students.sql`.
- Who reads students: admins (whole school), class teachers (`my_class_ids()`), parents and students (`my_family_student_ids()`).
- Full records only through `student_view()` and `guardian_view()`, which write the audit row. Search through `students_find()` (name, admission number, class, parent's phone).
- `students_import()` checks every row, then saves all or none, with one summary audit line.
- Parent and student sign-in accounts point at their record: `school_member.guardian_id` and `student_id`, given through `family_login_check()` and `people_add_family()`.

## 4. The gate rule (Stage 6)

`record_scan(token, method, gate, confirm_reentry)` keeps the reference's order of checks, with one change: the card is looked up **only within the officer's school**:

```sql
select * into v_card from card_token
 where token = upper(btrim(p_token))
   and school_id = my_school_id();
```

A card from any other school is therefore simply not found, and the screen shows **"Card not recognised"**. It never reveals that the card exists elsewhere (DECISIONS v1.2 item 6). Late uses the school's own `late_after` and time zone. The gate won't run until the school's start, late and close times are set.

## 5. Later phases

Portals, academics, progress and messaging (PRD 6.17), and fees follow the same rules: `school_id` on every table, composite links, access rules that check `my_school_id()` first, and guard tests.
