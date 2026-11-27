-- Step 6: staff profiles. Only the proprietor and admins keep the subject list and say who
-- teaches what; a teacher sees their own teaching; certificates are for the proprietor and admins
-- only, every view and opening is logged, and they are deleted only once someone has left.
begin;

create extension if not exists pgtap with schema extensions;

select plan(34);

insert into platform.schools (id, name, short_name, subdomain, brand_color, tint_color) values
  ('00000000-0000-0000-0000-0000000000aa', 'Profile School A', 'Prof A', 'prof-a', '#065F46', '#ECFDF5'),
  ('00000000-0000-0000-0000-0000000000bb', 'Profile School B', 'Prof B', 'prof-b', '#0A3D8F', '#EAF1FC');
insert into auth.users (id, email, aud, role, created_at) values
  ('00000000-0000-0000-0000-000000000001', 'owner-a@prof.test', 'authenticated', 'authenticated', now()),
  ('00000000-0000-0000-0000-00000000000a', 'admin-a@prof.test', 'authenticated', 'authenticated', now()),
  ('00000000-0000-0000-0000-00000000000c', 'teacher-a@prof.test', 'authenticated', 'authenticated', now()),
  ('00000000-0000-0000-0000-00000000000d', 'teacher2-a@prof.test', 'authenticated', 'authenticated', now()),
  ('00000000-0000-0000-0000-00000000000e', 'gate-a@prof.test', 'authenticated', 'authenticated', now()),
  ('00000000-0000-0000-0000-00000000000f', 'parent-a@prof.test', 'authenticated', 'authenticated', now()),
  ('00000000-0000-0000-0000-0000000000b1', 'admin-b@prof.test', 'authenticated', 'authenticated', now());
insert into public.school_member (school_id, user_id, full_name, email, role, must_change_password) values
  ('00000000-0000-0000-0000-0000000000aa', '00000000-0000-0000-0000-000000000001', 'Ola Owner', 'owner-a@prof.test', 'proprietor', false),
  ('00000000-0000-0000-0000-0000000000aa', '00000000-0000-0000-0000-00000000000a', 'Ada Admin', 'admin-a@prof.test', 'school_admin', false),
  ('00000000-0000-0000-0000-0000000000aa', '00000000-0000-0000-0000-00000000000c', 'Tobi Teacher', 'teacher-a@prof.test', 'teacher', false),
  ('00000000-0000-0000-0000-0000000000aa', '00000000-0000-0000-0000-00000000000d', 'Uche Teacher', 'teacher2-a@prof.test', 'teacher', false),
  ('00000000-0000-0000-0000-0000000000aa', '00000000-0000-0000-0000-00000000000e', 'Gift Gate', 'gate-a@prof.test', 'gate_officer', false),
  ('00000000-0000-0000-0000-0000000000aa', '00000000-0000-0000-0000-00000000000f', 'Pat Parent', 'parent-a@prof.test', 'parent', false),
  ('00000000-0000-0000-0000-0000000000bb', '00000000-0000-0000-0000-0000000000b1', 'Bayo Admin', 'admin-b@prof.test', 'school_admin', false);
insert into public.academic_year (id, school_id, name, starts_on, ends_on, is_current) values
  ('00000000-0000-0000-0000-00000000a001', '00000000-0000-0000-0000-0000000000aa', '2026/2027', '2026-09-07', '2027-07-23', true),
  ('00000000-0000-0000-0000-00000000a009', '00000000-0000-0000-0000-0000000000aa', '2025/2026', '2025-09-08', '2026-07-24', false),
  ('00000000-0000-0000-0000-00000000b001', '00000000-0000-0000-0000-0000000000bb', '2026/2027', '2026-09-07', '2027-07-23', true);
insert into public.class (id, school_id, academic_year_id, level, arm) values
  ('00000000-0000-0000-0000-00000000a021', '00000000-0000-0000-0000-0000000000aa', '00000000-0000-0000-0000-00000000a001', 'jss1', 'A'),
  ('00000000-0000-0000-0000-00000000a022', '00000000-0000-0000-0000-0000000000aa', '00000000-0000-0000-0000-00000000a001', 'jss1', 'B'),
  ('00000000-0000-0000-0000-00000000a029', '00000000-0000-0000-0000-0000000000aa', '00000000-0000-0000-0000-00000000a009', 'jss1', 'A'),
  ('00000000-0000-0000-0000-00000000b021', '00000000-0000-0000-0000-0000000000bb', '00000000-0000-0000-0000-00000000b001', 'jss1', 'A');

create function pg_temp.act_as(p_user uuid) returns void language plpgsql as $$
begin
  execute 'reset role';
  perform set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated', 'aal', 'aal2')::text, true);
  execute 'set local role authenticated';
end $$;
grant execute on function pg_temp.act_as(uuid) to authenticated;

create function pg_temp.log_count(p_action text) returns bigint language sql security definer as $$
  select count(*) from public.audit_log where school_id = '00000000-0000-0000-0000-0000000000aa' and action = p_action
$$;
grant execute on function pg_temp.log_count(text) to authenticated;

-- The test's own look at the records (the app never reads the table directly).
create function pg_temp.first_record() returns uuid language sql security definer as $$
  select id from public.staff_record where school_id = '00000000-0000-0000-0000-0000000000aa' limit 1
$$;
grant execute on function pg_temp.first_record() to authenticated;

-- ---------- The subject list ----------
select pg_temp.act_as('00000000-0000-0000-0000-00000000000c');
select throws_ok($$select public.subject_add('Mathematics')$$, '42501', null, 'A teacher can''t add subjects');
select throws_ok($$select public.subject_seed_defaults()$$, '42501', null, 'A teacher can''t start the subject list');

select pg_temp.act_as('00000000-0000-0000-0000-00000000000a');
select is(public.subject_seed_defaults() > 20, true, 'An admin starts with the usual subjects');
select is(public.subject_seed_defaults(), 0, 'Starting again adds nothing twice');
select throws_ok($$select public.subject_add('  mathematics ')$$, '23505', null, 'The same subject can''t be added twice, whatever the capitals');
select lives_ok($$select public.subject_add('Data Processing')$$, 'An admin adds the school''s own subject');
select lives_ok($$select public.subject_rename((select id from public.subject where name = 'Data Processing'), 'Data  Processing  2')$$,
  'An admin renames a subject');
select is((select name from public.subject where school_id = '00000000-0000-0000-0000-0000000000aa' and name like 'Data%'),
  'Data Processing 2', 'Extra spaces are tidied');

-- ---------- Who teaches what ----------
select pg_temp.act_as('00000000-0000-0000-0000-00000000000c');
select throws_ok($$select public.teaching_set('00000000-0000-0000-0000-00000000000c',
  (select id from public.subject where name = 'Mathematics' limit 1), array['00000000-0000-0000-0000-00000000a021'::uuid])$$,
  '42501', null, 'A teacher can''t give themselves a subject');

select pg_temp.act_as('00000000-0000-0000-0000-00000000000a');
select lives_ok($$select public.teaching_set('00000000-0000-0000-0000-00000000000c',
  (select id from public.subject where school_id = '00000000-0000-0000-0000-0000000000aa' and name = 'Mathematics'),
  array['00000000-0000-0000-0000-00000000a021'::uuid, '00000000-0000-0000-0000-00000000a022'::uuid])$$,
  'An admin gives a teacher Mathematics in two classes');
select throws_ok($$select public.teaching_set('00000000-0000-0000-0000-00000000000c',
  (select id from public.subject where school_id = '00000000-0000-0000-0000-0000000000aa' and name = 'Physics'),
  array['00000000-0000-0000-0000-00000000a029'::uuid])$$,
  '23514', null, 'Only classes of this school year');
select throws_ok($$select public.teaching_set('00000000-0000-0000-0000-00000000000c',
  (select id from public.subject where school_id = '00000000-0000-0000-0000-0000000000aa' and name = 'Physics'),
  array['00000000-0000-0000-0000-00000000b021'::uuid])$$,
  '23514', null, 'Never another school''s class');
select throws_ok($$select public.teaching_set('00000000-0000-0000-0000-00000000000f',
  (select id from public.subject where school_id = '00000000-0000-0000-0000-0000000000aa' and name = 'Physics'),
  array['00000000-0000-0000-0000-00000000a021'::uuid])$$,
  'P0002', null, 'Parents can''t be given subjects');
select is(pg_temp.log_count('teaching_set'), 1::bigint, 'Giving a subject is logged');
select is((select details ->> 'classes' from public.audit_log where action = 'teaching_set'
            and school_id = '00000000-0000-0000-0000-0000000000aa'), 'JSS 1A, JSS 1B', 'The log names the classes');

select pg_temp.act_as('00000000-0000-0000-0000-00000000000c');
select is((select count(*) from public.teaching), 2::bigint, 'A teacher sees their own teaching');
select pg_temp.act_as('00000000-0000-0000-0000-00000000000d');
select is((select count(*) from public.teaching), 0::bigint, 'Another teacher doesn''t see it');
select pg_temp.act_as('00000000-0000-0000-0000-00000000000f');
select is((select count(*) from public.subject) + (select count(*) from public.teaching), 0::bigint,
  'A parent sees no subjects or teaching (for now)');
select pg_temp.act_as('00000000-0000-0000-0000-0000000000b1');
select is((select count(*) from public.teaching), 0::bigint, 'Another school sees none of it');

select pg_temp.act_as('00000000-0000-0000-0000-00000000000a');
select lives_ok($$select public.teaching_set('00000000-0000-0000-0000-00000000000c',
  (select id from public.subject where school_id = '00000000-0000-0000-0000-0000000000aa' and name = 'Mathematics'), '{}')$$,
  'An empty list takes the subject away');
select is((select count(*) from public.teaching), 0::bigint, 'It is gone');

-- ---------- Certificates ----------
select throws_ok($$select public.staff_record_add('00000000-0000-0000-0000-00000000000c', 'degree', 'B.Ed. Mathematics',
  'University of Lagos', 2015, 'wrong/place.pdf')$$, '23514', null, 'A document must be in that person''s folder');
select lives_ok(format($$select public.staff_record_add('00000000-0000-0000-0000-00000000000c', 'degree', 'B.Ed. Mathematics',
  'University of Lagos', 2015, '%s')$$,
  '00000000-0000-0000-0000-0000000000aa/00000000-0000-0000-0000-00000000000c/' || gen_random_uuid() || '.pdf'),
  'An admin adds a teacher''s degree');
select throws_ok($$select public.staff_record_add('00000000-0000-0000-0000-000000000001', 'other', 'Owner''s record', null, null, null)$$,
  '42501', null, 'An admin can''t touch the proprietor''s records');

select is((select count(*) from public.staff_record), 0::bigint, 'Nobody reads the records table directly');
select is((select count(*) from public.staff_records_for('00000000-0000-0000-0000-00000000000c')), 1::bigint,
  'The admin reads them through the logged door');
select is(pg_temp.log_count('staff_records_viewed'), 1::bigint, 'That view is in the audit log');
select lives_ok($$select public.staff_record_file(pg_temp.first_record())$$, 'The admin opens the document');
select is(pg_temp.log_count('staff_record_opened'), 1::bigint, 'The opening is logged');

select pg_temp.act_as('00000000-0000-0000-0000-00000000000c');
select throws_ok($$select * from public.staff_records_for('00000000-0000-0000-0000-00000000000c')$$, '42501', null,
  'A teacher can''t read certificates, not even their own');

-- ---------- When someone leaves ----------
select pg_temp.act_as('00000000-0000-0000-0000-00000000000a');
select throws_ok($$select public.staff_records_delete_all('00000000-0000-0000-0000-00000000000c')$$, '23514', null,
  'Records aren''t deleted while the account is on');
select lives_ok($$select public.people_set_status('00000000-0000-0000-0000-00000000000c', 'disabled')$$, 'The teacher leaves: account switched off');
select is(cardinality(public.staff_records_delete_all('00000000-0000-0000-0000-00000000000c')), 1,
  'Then all their records go, and the document is handed back for deleting');
select is(pg_temp.log_count('staff_records_deleted'), 1::bigint, 'The deletion is logged');

select * from finish();
rollback;
