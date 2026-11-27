-- CLAUDE.md rule 2: automated proof that one school never sees or changes another
-- school's data, for EVERY school table and EVERY role (plus "not signed in").
--
-- Tables are found automatically, so each new table is covered the moment it exists.
-- Each new table must also get test rows below ("fixtures"); test 2 fails until it does,
-- so no table can slip through untested.
begin;

create extension if not exists pgtap with schema extensions;

select plan(8);

-- ---------- Two test schools, each with one person in every role ----------

insert into platform.schools (id, name, short_name, subdomain, brand_color, tint_color) values
  ('00000000-0000-0000-0000-0000000000aa', 'Matrix School A', 'Matrix A', 'matrix-a', '#065F46', '#ECFDF5'),
  ('00000000-0000-0000-0000-0000000000bb', 'Matrix School B', 'Matrix B', 'matrix-b', '#0A3D8F', '#EAF1FC');

insert into auth.users (id, email, aud, role)
select gen_random_uuid(), format('matrix-%s-%s@wardwise.test', s.tag, r.role), 'authenticated', 'authenticated'
from (values ('a'), ('b')) s(tag)
cross join unnest(enum_range(null::public.school_role)) r(role);

insert into public.school_member (school_id, user_id, full_name, email, role, must_change_password)
select case when u.email like 'matrix-a-%' then '00000000-0000-0000-0000-0000000000aa'::uuid
            else '00000000-0000-0000-0000-0000000000bb'::uuid end,
       u.id,
       initcap(replace(split_part(u.email, '@', 1), '-', ' ')),
       u.email,
       substring(split_part(u.email, '@', 1) from 10)::public.school_role,
       false
from auth.users u where u.email like 'matrix-%@wardwise.test';

-- ---------- Fixtures: at least one row per school in every school table ----------
-- (school_member rows exist above.) Add a line here for each new table.
insert into public.audit_log (school_id, action) values
  ('00000000-0000-0000-0000-0000000000aa', 'fixture'),
  ('00000000-0000-0000-0000-0000000000bb', 'fixture');
-- Stage 3: website tables. News fixtures are drafts, which no other school may ever see.
insert into public.website_settings (school_id, motto) values
  ('00000000-0000-0000-0000-0000000000aa', 'Fixture A'),
  ('00000000-0000-0000-0000-0000000000bb', 'Fixture B');
insert into public.website_page (school_id, page, body) values
  ('00000000-0000-0000-0000-0000000000aa', 'about', 'Fixture A'),
  ('00000000-0000-0000-0000-0000000000bb', 'about', 'Fixture B');
insert into public.news_post (school_id, title) values
  ('00000000-0000-0000-0000-0000000000aa', 'Fixture A draft'),
  ('00000000-0000-0000-0000-0000000000bb', 'Fixture B draft');
insert into public.gallery_photo (school_id, image_path, caption) values
  ('00000000-0000-0000-0000-0000000000aa', '00000000-0000-0000-0000-0000000000aa/gallery/a.webp', 'Fixture A'),
  ('00000000-0000-0000-0000-0000000000bb', '00000000-0000-0000-0000-0000000000bb/gallery/b.webp', 'Fixture B');
-- Stage 4: school years, classes, students and parents.
insert into public.academic_year (id, school_id, name, starts_on, ends_on, is_current) values
  ('00000000-0000-0000-0000-00000000a001', '00000000-0000-0000-0000-0000000000aa', '2026/2027', '2026-09-07', '2027-07-23', true),
  ('00000000-0000-0000-0000-00000000b001', '00000000-0000-0000-0000-0000000000bb', '2026/2027', '2026-09-07', '2027-07-23', true);
insert into public.term (school_id, academic_year_id, number, starts_on, ends_on) values
  ('00000000-0000-0000-0000-0000000000aa', '00000000-0000-0000-0000-00000000a001', 1, '2026-09-07', '2026-12-11'),
  ('00000000-0000-0000-0000-0000000000bb', '00000000-0000-0000-0000-00000000b001', 1, '2026-09-07', '2026-12-11');
insert into public.class (id, school_id, academic_year_id, level, arm) values
  ('00000000-0000-0000-0000-00000000a002', '00000000-0000-0000-0000-0000000000aa', '00000000-0000-0000-0000-00000000a001', 'jss1', 'A'),
  ('00000000-0000-0000-0000-00000000b002', '00000000-0000-0000-0000-0000000000bb', '00000000-0000-0000-0000-00000000b001', 'jss1', 'A');
insert into public.student (id, school_id, admission_no, full_name, class_id) values
  ('00000000-0000-0000-0000-00000000a003', '00000000-0000-0000-0000-0000000000aa', 'A/001', 'Fixture Student A', '00000000-0000-0000-0000-00000000a002'),
  ('00000000-0000-0000-0000-00000000b003', '00000000-0000-0000-0000-0000000000bb', 'B/001', 'Fixture Student B', '00000000-0000-0000-0000-00000000b002');
insert into public.guardian (id, school_id, full_name, phone) values
  ('00000000-0000-0000-0000-00000000a004', '00000000-0000-0000-0000-0000000000aa', 'Fixture Parent A', '+2348000000901'),
  ('00000000-0000-0000-0000-00000000b004', '00000000-0000-0000-0000-0000000000bb', 'Fixture Parent B', '+2348000000901');
insert into public.student_guardian (school_id, student_id, guardian_id, relationship, is_primary) values
  ('00000000-0000-0000-0000-0000000000aa', '00000000-0000-0000-0000-00000000a003', '00000000-0000-0000-0000-00000000a004', 'mother', true),
  ('00000000-0000-0000-0000-0000000000bb', '00000000-0000-0000-0000-00000000b003', '00000000-0000-0000-0000-00000000b004', 'mother', true);
-- Stage 5: ID cards.
insert into public.card_token (school_id, student_id, token) values
  ('00000000-0000-0000-0000-0000000000aa', '00000000-0000-0000-0000-00000000a003', 'AAAAAAAAAAAAAAAAAAAAAAAA'),
  ('00000000-0000-0000-0000-0000000000bb', '00000000-0000-0000-0000-00000000b003', 'BBBBBBBBBBBBBBBBBBBBBBBB');
-- Stage 6: the gate (entries, a correction, an early dismissal, a day pass).
insert into public.day_pass (school_id, student_id, token, valid_on) values
  ('00000000-0000-0000-0000-0000000000aa', '00000000-0000-0000-0000-00000000a003', 'CCCCCCCCCCCCCCCCCCCCCCCC', current_date),
  ('00000000-0000-0000-0000-0000000000bb', '00000000-0000-0000-0000-00000000b003', 'DDDDDDDDDDDDDDDDDDDDDDDD', current_date);
insert into public.attendance_event (id, school_id, student_id, kind, method, gate, card_id) values
  ('00000000-0000-0000-0000-00000000a005', '00000000-0000-0000-0000-0000000000aa', '00000000-0000-0000-0000-00000000a003', 'in', 'scanner', 'Main gate',
   (select id from public.card_token where token = 'AAAAAAAAAAAAAAAAAAAAAAAA')),
  ('00000000-0000-0000-0000-00000000b005', '00000000-0000-0000-0000-0000000000bb', '00000000-0000-0000-0000-00000000b003', 'in', 'scanner', 'Main gate',
   (select id from public.card_token where token = 'BBBBBBBBBBBBBBBBBBBBBBBB'));
insert into public.attendance_correction (school_id, event_id, reason) values
  ('00000000-0000-0000-0000-0000000000aa', '00000000-0000-0000-0000-00000000a005', 'Fixture A'),
  ('00000000-0000-0000-0000-0000000000bb', '00000000-0000-0000-0000-00000000b005', 'Fixture B');
insert into public.early_dismissal (school_id, student_id, day, reason) values
  ('00000000-0000-0000-0000-0000000000aa', '00000000-0000-0000-0000-00000000a003', current_date, 'Fixture A'),
  ('00000000-0000-0000-0000-0000000000bb', '00000000-0000-0000-0000-00000000b003', current_date, 'Fixture B');
-- Stage 7: parent messages, wording and password codes.
insert into public.message_template (school_id, kind, body) values
  ('00000000-0000-0000-0000-0000000000aa', 'check_in', 'Fixture A {first_name}'),
  ('00000000-0000-0000-0000-0000000000bb', 'check_in', 'Fixture B {first_name}');
insert into public.message (school_id, guardian_id, student_id, kind, channel, to_phone, body, day) values
  ('00000000-0000-0000-0000-0000000000aa', '00000000-0000-0000-0000-00000000a004', '00000000-0000-0000-0000-00000000a003', 'check_in', 'whatsapp', '+2348000000901', 'Fixture A', current_date),
  ('00000000-0000-0000-0000-0000000000bb', '00000000-0000-0000-0000-00000000b004', '00000000-0000-0000-0000-00000000b003', 'check_in', 'whatsapp', '+2348000000901', 'Fixture B', current_date);
insert into public.password_reset_code (school_id, user_id, code_hash, expires_at)
  select m.school_id, m.user_id, 'fixture', now() from public.school_member m
  where m.role = 'gate_officer' and m.school_id in ('00000000-0000-0000-0000-0000000000aa', '00000000-0000-0000-0000-0000000000bb');
-- Stage 10: two-step backup codes.
insert into public.two_step_backup_code (school_id, user_id, code_hash)
  select m.school_id, m.user_id, 'fixture' from public.school_member m
  where m.role = 'school_admin' and m.school_id in ('00000000-0000-0000-0000-0000000000aa', '00000000-0000-0000-0000-0000000000bb');
-- Stage 8: the holiday calendar and excused absences.
insert into public.non_school_day (school_id, day, name) values
  ('00000000-0000-0000-0000-0000000000aa', '2026-12-25', 'Fixture A'),
  ('00000000-0000-0000-0000-0000000000bb', '2026-12-25', 'Fixture B');
insert into public.excused_absence (school_id, student_id, day, reason) values
  ('00000000-0000-0000-0000-0000000000aa', '00000000-0000-0000-0000-00000000a003', '2026-11-02', 'Fixture A'),
  ('00000000-0000-0000-0000-0000000000bb', '00000000-0000-0000-0000-00000000b003', '2026-11-02', 'Fixture B');
-- Each school's parent and student accounts point at their own records, and the teacher
-- leads the class, so every role really can see something at their own school.
update public.school_member m set guardian_id = case m.school_id
    when '00000000-0000-0000-0000-0000000000aa' then '00000000-0000-0000-0000-00000000a004'::uuid
    else '00000000-0000-0000-0000-00000000b004'::uuid end
  where m.role = 'parent' and m.school_id in ('00000000-0000-0000-0000-0000000000aa', '00000000-0000-0000-0000-0000000000bb');
update public.school_member m set student_id = case m.school_id
    when '00000000-0000-0000-0000-0000000000aa' then '00000000-0000-0000-0000-00000000a003'::uuid
    else '00000000-0000-0000-0000-00000000b003'::uuid end
  where m.role = 'student' and m.school_id in ('00000000-0000-0000-0000-0000000000aa', '00000000-0000-0000-0000-0000000000bb');
-- Stage 10c-4: each school's parent has a phone with alerts turned on.
insert into public.push_device (school_id, user_id, guardian_id, endpoint, p256dh, auth, label)
  select m.school_id, m.user_id, m.guardian_id, 'https://push.practice.test/' || m.user_id, repeat('B', 87), repeat('a', 22), 'Fixture'
  from public.school_member m
  where m.role = 'parent' and m.school_id in ('00000000-0000-0000-0000-0000000000aa', '00000000-0000-0000-0000-0000000000bb');
-- Step 6: subjects, who teaches what, and certificates.
insert into public.subject (id, school_id, name) values
  ('00000000-0000-0000-0000-00000000a006', '00000000-0000-0000-0000-0000000000aa', 'Fixture A'),
  ('00000000-0000-0000-0000-00000000b006', '00000000-0000-0000-0000-0000000000bb', 'Fixture B');
insert into public.teaching (school_id, teacher_id, subject_id, class_id)
  select m.school_id, m.user_id,
         case m.school_id when '00000000-0000-0000-0000-0000000000aa' then '00000000-0000-0000-0000-00000000a006'::uuid else '00000000-0000-0000-0000-00000000b006'::uuid end,
         case m.school_id when '00000000-0000-0000-0000-0000000000aa' then '00000000-0000-0000-0000-00000000a002'::uuid else '00000000-0000-0000-0000-00000000b002'::uuid end
  from public.school_member m
  where m.role = 'teacher' and m.school_id in ('00000000-0000-0000-0000-0000000000aa', '00000000-0000-0000-0000-0000000000bb');
insert into public.staff_record (school_id, user_id, kind, title)
  select m.school_id, m.user_id, 'teaching', 'Fixture certificate' from public.school_member m
  where m.role = 'teacher' and m.school_id in ('00000000-0000-0000-0000-0000000000aa', '00000000-0000-0000-0000-0000000000bb');
-- Step 7: a chat between each school's parent family and its teacher.
insert into public.chat (id, school_id, guardian_id, staff_id)
  select case m.school_id when '00000000-0000-0000-0000-0000000000aa' then '00000000-0000-0000-0000-00000000a007'::uuid else '00000000-0000-0000-0000-00000000b007'::uuid end,
         m.school_id,
         case m.school_id when '00000000-0000-0000-0000-0000000000aa' then '00000000-0000-0000-0000-00000000a004'::uuid else '00000000-0000-0000-0000-00000000b004'::uuid end,
         m.user_id
  from public.school_member m
  where m.role = 'teacher' and m.school_id in ('00000000-0000-0000-0000-0000000000aa', '00000000-0000-0000-0000-0000000000bb');
insert into public.chat_message (school_id, chat_id, sender_id, body)
  select c.school_id, c.id, c.staff_id, 'Fixture' from public.chat c
  where c.school_id in ('00000000-0000-0000-0000-0000000000aa', '00000000-0000-0000-0000-0000000000bb');
insert into public.chat_read (school_id, chat_id, user_id)
  select c.school_id, c.id, c.staff_id from public.chat c
  where c.school_id in ('00000000-0000-0000-0000-0000000000aa', '00000000-0000-0000-0000-0000000000bb');
-- Step 8: grading, a score, a note and a published result for each school.
insert into public.grading (school_id) values
  ('00000000-0000-0000-0000-0000000000aa'), ('00000000-0000-0000-0000-0000000000bb');
insert into public.score (school_id, term_id, class_id, subject_id, student_id, ca, exam)
  select t.school_id, t.id,
         case t.school_id when '00000000-0000-0000-0000-0000000000aa' then '00000000-0000-0000-0000-00000000a002'::uuid else '00000000-0000-0000-0000-00000000b002'::uuid end,
         case t.school_id when '00000000-0000-0000-0000-0000000000aa' then '00000000-0000-0000-0000-00000000a006'::uuid else '00000000-0000-0000-0000-00000000b006'::uuid end,
         case t.school_id when '00000000-0000-0000-0000-0000000000aa' then '00000000-0000-0000-0000-00000000a003'::uuid else '00000000-0000-0000-0000-00000000b003'::uuid end,
         30, 50
  from public.term t where t.school_id in ('00000000-0000-0000-0000-0000000000aa', '00000000-0000-0000-0000-0000000000bb');
insert into public.result_note (school_id, term_id, student_id, teacher_comment)
  select sc.school_id, sc.term_id, sc.student_id, 'Fixture' from public.score sc
  where sc.school_id in ('00000000-0000-0000-0000-0000000000aa', '00000000-0000-0000-0000-0000000000bb');
insert into public.result_release (school_id, term_id, class_id)
  select sc.school_id, sc.term_id, sc.class_id from public.score sc
  where sc.school_id in ('00000000-0000-0000-0000-0000000000aa', '00000000-0000-0000-0000-0000000000bb');
-- Step 9: a photo of each school's student, sent by its parent and waiting for the school.
insert into public.photo_request (school_id, student_id, guardian_id, requested_by, path)
  select m.school_id, m2.student_id, m.guardian_id, m.user_id, m.school_id || '/requests/' || m2.student_id || '/00000000-0000-0000-0000-000000000000.webp'
  from public.school_member m
  join public.school_member m2 on m2.school_id = m.school_id and m2.role = 'student'
  where m.role = 'parent' and m.school_id in ('00000000-0000-0000-0000-0000000000aa', '00000000-0000-0000-0000-0000000000bb');
update public.class c set class_teacher_id = (
    select user_id from public.school_member m where m.school_id = c.school_id and m.role = 'teacher')
  where c.school_id in ('00000000-0000-0000-0000-0000000000aa', '00000000-0000-0000-0000-0000000000bb');

-- ---------- The matrix ----------

create function pg_temp.school_tables() returns text[]
language sql as $$
  select coalesce(array_agg(c.relname::text order by c.relname), '{}')
  from pg_class c
  join pg_namespace n on n.oid = c.relnamespace
  join pg_attribute a on a.attrelid = c.oid and a.attname = 'school_id' and not a.attisdropped
  where n.nspname = 'public' and c.relkind in ('r', 'p')
$$;

create function pg_temp.tables_missing_fixtures(p_tables text[]) returns text[]
language plpgsql as $$
declare
  t text;
  n int;
  missing text[] := '{}';
begin
  foreach t in array p_tables loop
    execute format('select count(distinct school_id) from public.%I where school_id = any ($1)', t)
      using array['00000000-0000-0000-0000-0000000000aa', '00000000-0000-0000-0000-0000000000bb']::uuid[]
      into n;
    if n < 2 then missing := missing || t; end if;
  end loop;
  return missing;
end $$;

-- Tries every forbidden thing as every person; returns every one that worked (a leak).
-- Tables visitors may read (the public website), marked 'wardwise:public-read'.
create function pg_temp.public_read_tables() returns text[]
language sql as $$
  select coalesce(array_agg(c.relname::text), '{}')
  from pg_class c join pg_namespace n on n.oid = c.relnamespace
  where n.nspname = 'public' and obj_description(c.oid, 'pg_class') = 'wardwise:public-read'
$$;

create function pg_temp.leaks(p_tables text[]) returns text[]
language plpgsql as $$
declare
  public_read text[] := pg_temp.public_read_tables();
  a constant uuid := '00000000-0000-0000-0000-0000000000aa';
  b constant uuid := '00000000-0000-0000-0000-0000000000bb';
  who record;
  t text;
  n bigint;
  mine uuid;
  other uuid;
  found text[] := '{}';
begin
  for who in
    select m.user_id, m.school_id, m.role::text as role from public.school_member m where m.school_id in (a, b)
    union all select null, a, 'not signed in'
    union all select null, b, 'not signed in'
  loop
    mine := who.school_id;
    other := case when mine = a then b else a end;

    execute 'reset role';
    if who.user_id is null then
      perform set_config('request.jwt.claims', '{"role":"anon"}', true);
      execute 'set local role anon';
    else
      perform set_config('request.jwt.claims',
        json_build_object('sub', who.user_id, 'role', 'authenticated', 'aal', 'aal2')::text, true);
      execute 'set local role authenticated';
    end if;

    foreach t in array p_tables loop
      if not t = any (public_read) then
        begin
          execute format('select count(*) from public.%I where school_id = $1', t) using other into n;
          if n > 0 then found := found || format('%s can READ the other school''s %s', who.role, t); end if;
        exception when insufficient_privilege then null;
        end;
      end if;

      begin
        execute format('update public.%I set school_id = school_id where school_id = $1', t) using other;
        get diagnostics n = row_count;
        if n > 0 then found := found || format('%s can CHANGE the other school''s %s', who.role, t); end if;
      exception when insufficient_privilege or restrict_violation then null;
      end;

      begin
        execute format('delete from public.%I where school_id = $1', t) using other;
        get diagnostics n = row_count;
        if n > 0 then found := found || format('%s can DELETE the other school''s %s', who.role, t); end if;
      exception when insufficient_privilege or restrict_violation then null;
      end;

      begin
        execute format('update public.%I set school_id = $1 where school_id = $2', t) using other, mine;
        get diagnostics n = row_count;
        if n > 0 then found := found || format('%s can MOVE rows of %s into the other school', who.role, t); end if;
      exception when insufficient_privilege or restrict_violation or unique_violation then null;
      end;
    end loop;
  end loop;
  execute 'reset role';
  return found;
end $$;

-- Access rules that don't check the school (a rule must mention my_school_id()).
create function pg_temp.rules_without_school_check(p_tables text[]) returns text[]
language sql as $$
  select coalesce(array_agg(format('%s: %s', p.tablename, p.policyname) order by 1), '{}')
  from pg_policies p
  where p.schemaname = 'public' and p.tablename = any (p_tables)
    and coalesce(p.qual, '') || coalesce(p.with_check, '') not like '%my_school_id()%'
    -- Visitors' read rules on public website tables don't belong to a school; every
    -- rule that lets anyone CHANGE anything still must.
    and not (p.cmd = 'SELECT' and p.tablename = any (pg_temp.public_read_tables()))
$$;

-- 1. The matrix has real tables to check.
select ok(array_length(pg_temp.school_tables(), 1) >= 2, 'School tables were found to check');

-- 2. Every school table has test rows for both schools (so nothing is checked against an empty table).
select is(pg_temp.tables_missing_fixtures(pg_temp.school_tables()), '{}'::text[],
  'Every school table has test rows for both schools (add fixtures above for new tables)');

-- 3. Every role, both directions: nobody reads, changes, deletes or moves the other school's rows.
select is(pg_temp.leaks(pg_temp.school_tables()), '{}'::text[],
  'No role at either school can read, change, delete or move the other school''s rows');

-- 4. Every access rule checks the school (this also covers adding rows).
select is(pg_temp.rules_without_school_check(pg_temp.school_tables()), '{}'::text[],
  'Every access rule on a school table checks the person''s school');

-- 5. Each test person really is in place: 6 roles x 2 schools.
select is((select count(*)::int from public.school_member
           where school_id in ('00000000-0000-0000-0000-0000000000aa', '00000000-0000-0000-0000-0000000000bb')),
  12, 'One test person per role at each school');

-- ---------- Self-test: a deliberately leaky table must be caught ----------
create table public.matrix_selftest_leaky (school_id uuid not null, note text);
alter table public.matrix_selftest_leaky enable row level security;
create policy leaky_everything on public.matrix_selftest_leaky for all using (true) with check (true);
grant all on public.matrix_selftest_leaky to anon, authenticated;
insert into public.matrix_selftest_leaky values
  ('00000000-0000-0000-0000-0000000000aa', 'a'), ('00000000-0000-0000-0000-0000000000bb', 'b');

-- Run once: the leaky table really is read, changed, deleted and moved during the run.
create temp table selftest_found as
  select unnest(pg_temp.leaks(array['matrix_selftest_leaky'])) as leak;

select ok((select count(*) from selftest_found) > 0,
  'Self-test: the matrix catches a table that leaks between schools');
select ok(
  (select bool_or(leak like '%READ%') and bool_or(leak like '%CHANGE%') and bool_or(leak like '%DELETE%')
   from selftest_found),
  'Self-test: it reports reading, changing and deleting');
select is(pg_temp.rules_without_school_check(array['matrix_selftest_leaky']),
  array['matrix_selftest_leaky: leaky_everything'],
  'Self-test: it catches an access rule that ignores the school');

select * from finish();
rollback;
