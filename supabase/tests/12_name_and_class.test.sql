-- Stage 9 follow-up: only the proprietor changes the school's name (logged; the colour stays
-- Wardwise's), and a teacher's live view shows their own class only.
begin;

create extension if not exists pgtap with schema extensions;

select plan(9);

insert into platform.schools (id, name, short_name, subdomain, brand_color, tint_color) values
  ('00000000-0000-0000-0000-0000000000aa', 'Name School A', 'Name A', 'name-a', '#065F46', '#ECFDF5');
insert into auth.users (id, email, aud, role, created_at) values
  ('00000000-0000-0000-0000-00000000000a', 'prop-a@name.test', 'authenticated', 'authenticated', now()),
  ('00000000-0000-0000-0000-00000000000b', 'admin-a@name.test', 'authenticated', 'authenticated', now()),
  ('00000000-0000-0000-0000-00000000000c', 'teacher-a@name.test', 'authenticated', 'authenticated', now());
insert into public.school_member (school_id, user_id, full_name, email, role, must_change_password) values
  ('00000000-0000-0000-0000-0000000000aa', '00000000-0000-0000-0000-00000000000a', 'Pat Proprietor', 'prop-a@name.test', 'proprietor', false),
  ('00000000-0000-0000-0000-0000000000aa', '00000000-0000-0000-0000-00000000000b', 'Ada Admin', 'admin-a@name.test', 'school_admin', false),
  ('00000000-0000-0000-0000-0000000000aa', '00000000-0000-0000-0000-00000000000c', 'Tobi Teacher', 'teacher-a@name.test', 'teacher', false);
insert into public.academic_year (id, school_id, name, starts_on, ends_on, is_current) values
  ('00000000-0000-0000-0000-0000000b0001', '00000000-0000-0000-0000-0000000000aa', '2026/2027', '2026-09-07', '2027-07-23', true);
insert into public.class (id, school_id, academic_year_id, level, arm, class_teacher_id) values
  ('00000000-0000-0000-0000-0000000b0011', '00000000-0000-0000-0000-0000000000aa', '00000000-0000-0000-0000-0000000b0001', 'jss1', 'A', '00000000-0000-0000-0000-00000000000c'),
  ('00000000-0000-0000-0000-0000000b0012', '00000000-0000-0000-0000-0000000000aa', '00000000-0000-0000-0000-0000000b0001', 'jss2', 'A', null);
insert into public.student (id, school_id, admission_no, full_name, class_id) values
  ('00000000-0000-0000-0000-0000000b0021', '00000000-0000-0000-0000-0000000000aa', 'NA/001', 'Tolu Bello', '00000000-0000-0000-0000-0000000b0011'),
  ('00000000-0000-0000-0000-0000000b0022', '00000000-0000-0000-0000-0000000000aa', 'NA/002', 'Carl Eze', '00000000-0000-0000-0000-0000000b0011'),
  ('00000000-0000-0000-0000-0000000b0023', '00000000-0000-0000-0000-0000000000aa', 'NA/003', 'Bayo Okoro', '00000000-0000-0000-0000-0000000b0012');
insert into public.attendance_event (school_id, student_id, kind, at, method, gate, manual_reason, is_late) values
  ('00000000-0000-0000-0000-0000000000aa', '00000000-0000-0000-0000-0000000b0021', 'in', now() - interval '1 minute', 'manual', 'Main gate', 'forgot_card', true);

create function pg_temp.act_as(p_user uuid) returns void language plpgsql as $$
begin
  execute 'reset role';
  perform set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated', 'aal', 'aal2')::text, true);
  execute 'set local role authenticated';
end $$;
grant execute on function pg_temp.act_as(uuid) to authenticated;

-- ---------- The school's name ----------
select pg_temp.act_as('00000000-0000-0000-0000-00000000000b');
select throws_ok($$select public.school_name_set('New Name', 'New')$$, '42501', null, 'A school admin can''t change the name');
select pg_temp.act_as('00000000-0000-0000-0000-00000000000a');
select throws_ok($$select public.school_name_set('X', 'Name A')$$, '23514', 'The school''s name must be 2 to 120 characters.',
  'A name that''s too short is refused');
select is(public.school_name_set('Name School Academy', 'Academy'), 'name-a', 'The proprietor changes the name');
reset role;
select is((select name || ' / ' || short_name || ' / ' || brand_color from platform.schools where id = '00000000-0000-0000-0000-0000000000aa'),
  'Name School Academy / Academy / #065F46', 'The name and short name change; the colour stays as Wardwise set it');
select is((select details ->> 'from' from public.audit_log where school_id = '00000000-0000-0000-0000-0000000000aa' and action = 'school_name_changed'),
  'Name School A', 'The change is in the audit log, with the old name');

-- ---------- A teacher's own class today ----------
select pg_temp.act_as('00000000-0000-0000-0000-00000000000c');
select is((select array_agg(full_name || ':' || state order by full_name) from public.my_class_today()),
  array['Carl Eze:none', 'Tolu Bello:in'], 'A teacher sees their own class: who is in, who isn''t yet');
select is((select late from public.my_class_today() where full_name = 'Tolu Bello'), true, 'And who was late');
select is((select count(*)::int from public.my_class_today() where full_name = 'Bayo Okoro'), 0,
  'Never another class''s students');
select pg_temp.act_as('00000000-0000-0000-0000-00000000000b');
select is((select count(*)::int from public.my_class_today()), 0, 'An admin gets nothing from the teacher''s view (they have the dashboard)');

select * from finish();
rollback;
