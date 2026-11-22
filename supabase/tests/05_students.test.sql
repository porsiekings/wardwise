-- Stage 4: students, parents and spreadsheet import.
-- Who sees which student (PRD 6.2), nothing is deleted (FR-3.8), every look at a full
-- record is logged (CLAUDE.md rule 4), and an import saves all rows or none (FR-3.4).
begin;

create extension if not exists pgtap with schema extensions;

select plan(31);

insert into platform.schools (id, name, short_name, subdomain, brand_color, tint_color) values
  ('00000000-0000-0000-0000-0000000000aa', 'Pupil School A', 'Pupil A', 'pupil-a', '#065F46', '#ECFDF5'),
  ('00000000-0000-0000-0000-0000000000bb', 'Pupil School B', 'Pupil B', 'pupil-b', '#0A3D8F', '#EAF1FC');

insert into auth.users (id, email, aud, role, created_at) values
  ('00000000-0000-0000-0000-00000000000a', 'admin-a@pupil.test', 'authenticated', 'authenticated', now()),
  ('00000000-0000-0000-0000-00000000000b', 'teacher-a@pupil.test', 'authenticated', 'authenticated', now()),
  ('00000000-0000-0000-0000-00000000000c', 'teacher2-a@pupil.test', 'authenticated', 'authenticated', now()),
  ('00000000-0000-0000-0000-00000000000d', 'gate-a@pupil.test', 'authenticated', 'authenticated', now()),
  ('00000000-0000-0000-0000-00000000000e', 'parent-a@pupil.test', 'authenticated', 'authenticated', now()),
  ('00000000-0000-0000-0000-00000000000f', 'student-a@pupil.test', 'authenticated', 'authenticated', now()),
  ('00000000-0000-0000-0000-000000000010', 'admin-b@pupil.test', 'authenticated', 'authenticated', now()),
  ('00000000-0000-0000-0000-000000000011', 'new-parent@pupil.test', 'authenticated', 'authenticated', now());

insert into public.school_member (school_id, user_id, full_name, email, role, must_change_password) values
  ('00000000-0000-0000-0000-0000000000aa', '00000000-0000-0000-0000-00000000000a', 'Ada Admin', 'admin-a@pupil.test', 'school_admin', false),
  ('00000000-0000-0000-0000-0000000000aa', '00000000-0000-0000-0000-00000000000b', 'Tobi Teacher', 'teacher-a@pupil.test', 'teacher', false),
  ('00000000-0000-0000-0000-0000000000aa', '00000000-0000-0000-0000-00000000000c', 'Kemi Teacher', 'teacher2-a@pupil.test', 'teacher', false),
  ('00000000-0000-0000-0000-0000000000aa', '00000000-0000-0000-0000-00000000000d', 'Gbenga Gate', 'gate-a@pupil.test', 'gate_officer', false),
  ('00000000-0000-0000-0000-0000000000bb', '00000000-0000-0000-0000-000000000010', 'Bola Admin', 'admin-b@pupil.test', 'school_admin', false);

insert into public.academic_year (id, school_id, name, starts_on, ends_on, is_current) values
  ('00000000-0000-0000-0000-0000000a0001', '00000000-0000-0000-0000-0000000000aa', '2026/2027', '2026-09-07', '2027-07-23', true);
insert into public.class (id, school_id, academic_year_id, level, arm, class_teacher_id) values
  ('00000000-0000-0000-0000-0000000a0011', '00000000-0000-0000-0000-0000000000aa', '00000000-0000-0000-0000-0000000a0001', 'jss1', 'A', '00000000-0000-0000-0000-00000000000b'),
  ('00000000-0000-0000-0000-0000000a0012', '00000000-0000-0000-0000-0000000000aa', '00000000-0000-0000-0000-0000000a0001', 'jss2', 'B', null);
-- Tolu and Femi are siblings (same mother); Chidi has another parent.
insert into public.student (id, school_id, admission_no, full_name, class_id) values
  ('00000000-0000-0000-0000-0000000a0021', '00000000-0000-0000-0000-0000000000aa', 'PA/001', 'Tolu Bello', '00000000-0000-0000-0000-0000000a0011'),
  ('00000000-0000-0000-0000-0000000a0022', '00000000-0000-0000-0000-0000000000aa', 'PA/002', 'Femi Bello', '00000000-0000-0000-0000-0000000a0012'),
  ('00000000-0000-0000-0000-0000000a0023', '00000000-0000-0000-0000-0000000000aa', 'PA/003', 'Chidi Okafor', '00000000-0000-0000-0000-0000000a0011');
insert into public.guardian (id, school_id, full_name, phone) values
  ('00000000-0000-0000-0000-0000000a0031', '00000000-0000-0000-0000-0000000000aa', 'Funke Bello', '+2348000000001'),
  ('00000000-0000-0000-0000-0000000a0032', '00000000-0000-0000-0000-0000000000aa', 'Ngozi Okafor', '+2348000000002');
insert into public.student_guardian (school_id, student_id, guardian_id, relationship, is_primary) values
  ('00000000-0000-0000-0000-0000000000aa', '00000000-0000-0000-0000-0000000a0021', '00000000-0000-0000-0000-0000000a0031', 'mother', true),
  ('00000000-0000-0000-0000-0000000000aa', '00000000-0000-0000-0000-0000000a0022', '00000000-0000-0000-0000-0000000a0031', 'mother', true),
  ('00000000-0000-0000-0000-0000000000aa', '00000000-0000-0000-0000-0000000a0023', '00000000-0000-0000-0000-0000000a0032', 'mother', true);
insert into public.school_member (school_id, user_id, full_name, email, phone, role, guardian_id, student_id, must_change_password) values
  ('00000000-0000-0000-0000-0000000000aa', '00000000-0000-0000-0000-00000000000e', 'Funke Bello', null, '+2348000000001', 'parent', '00000000-0000-0000-0000-0000000a0031', null, false),
  ('00000000-0000-0000-0000-0000000000aa', '00000000-0000-0000-0000-00000000000f', 'Tolu Bello', 'student-a@pupil.test', null, 'student', null, '00000000-0000-0000-0000-0000000a0021', false);

create function pg_temp.act_as(p_user uuid) returns void language plpgsql as $$
begin
  execute 'reset role';
  perform set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated', 'aal', 'aal2')::text, true);
  execute 'set local role authenticated';
end $$;
grant execute on function pg_temp.act_as(uuid) to authenticated;

create function pg_temp.names() returns text[] language sql as $$
  select coalesce(array_agg(full_name order by full_name), '{}') from public.student
  where school_id = '00000000-0000-0000-0000-0000000000aa'
$$;
grant execute on function pg_temp.names() to authenticated;

-- ---------- Who sees which students ----------
select pg_temp.act_as('00000000-0000-0000-0000-00000000000b');
select is(pg_temp.names(), array['Chidi Okafor', 'Tolu Bello'], 'A class teacher sees only the students in their class');
select is((select count(*)::int from public.guardian), 0, 'A teacher sees no parents'' details');
select throws_ok($$select public.student_view('00000000-0000-0000-0000-0000000a0021')$$, '42501', null,
  'A teacher cannot open a full student record');

select pg_temp.act_as('00000000-0000-0000-0000-00000000000c');
select is(pg_temp.names(), '{}'::text[], 'A teacher without a class sees no students');

select pg_temp.act_as('00000000-0000-0000-0000-00000000000d');
select is(pg_temp.names(), '{}'::text[], 'A gate officer sees no students yet (their search comes in Stage 6)');

select pg_temp.act_as('00000000-0000-0000-0000-00000000000e');
select is(pg_temp.names(), array['Femi Bello', 'Tolu Bello'], 'A parent sees only their own children (FR-8.6)');
select is((select array_agg(full_name) from public.guardian), array['Funke Bello'], 'A parent sees only their own parent details');
select is((select array_agg(full_name order by full_name) from public.my_family()), array['Femi Bello', 'Tolu Bello'],
  'A parent''s home lists their children');

select pg_temp.act_as('00000000-0000-0000-0000-00000000000f');
select is(pg_temp.names(), array['Tolu Bello'], 'A student sees only themselves (FR-9.3)');
select is((select count(*)::int from public.guardian), 0, 'A student sees no parents'' details');

-- ---------- Nothing is deleted; only admins change records ----------
select pg_temp.act_as('00000000-0000-0000-0000-00000000000a');
select throws_ok($$delete from public.student where id = '00000000-0000-0000-0000-0000000a0021'$$, '42501', null,
  'Even an admin cannot delete a student (FR-3.8): the status changes instead');
select lives_ok($$update public.student set status = 'withdrawn' where id = '00000000-0000-0000-0000-0000000a0023'$$,
  'An admin can change a student''s status');

select pg_temp.act_as('00000000-0000-0000-0000-00000000000b');
update public.student set full_name = 'Changed by teacher' where id = '00000000-0000-0000-0000-0000000a0021';
select pg_temp.act_as('00000000-0000-0000-0000-00000000000e');
update public.student set full_name = 'Changed by parent' where id = '00000000-0000-0000-0000-0000000a0021';
reset role;
select is((select full_name from public.student where id = '00000000-0000-0000-0000-0000000a0021'), 'Tolu Bello',
  'Teachers and parents cannot change a student record');

-- ---------- Looking at a full record is always logged ----------
select pg_temp.act_as('00000000-0000-0000-0000-00000000000a');
select is(jsonb_array_length(public.student_view('00000000-0000-0000-0000-0000000a0021') -> 'guardians'), 1,
  'An admin opens a student record with their parents');
select is((public.guardian_view('00000000-0000-0000-0000-0000000a0031') -> 'children' -> 0 ->> 'full_name'), 'Femi Bello',
  'An admin opens a parent record with their children');
reset role;
select is((select array_agg(action order by action) from public.audit_log
            where school_id = '00000000-0000-0000-0000-0000000000aa' and action like '%viewed'),
  array['guardian_viewed', 'student_viewed'], 'Every look at a full record is in the audit log (rule 4)');
select is((select count(*)::int from public.audit_log
            where school_id = '00000000-0000-0000-0000-0000000000aa' and action = 'student_status_changed'), 1,
  'A status change is in the audit log');

select pg_temp.act_as('00000000-0000-0000-0000-000000000010');
select throws_ok($$select public.student_view('00000000-0000-0000-0000-0000000a0021')$$, 'P0002', 'Student not found.',
  'Another school''s admin cannot open the record: it looks like it doesn''t exist');
select throws_ok($$select public.guardian_link('00000000-0000-0000-0000-0000000a0021', 'Intruder', '0803 111 2222', null, 'uncle', false)$$,
  'P0002', null, 'Another school''s admin cannot link a parent to this school''s student');

-- ---------- Finding students (FR-3.5) ----------
select pg_temp.act_as('00000000-0000-0000-0000-00000000000a');
select is((select array_agg(full_name order by full_name) from public.students_find('0800 000 0001', null, null)),
  array['Femi Bello', 'Tolu Bello'], 'Search by a parent''s phone finds all their children');
select is((select array_agg(full_name) from public.students_find('pa/003', null, null)), array['Chidi Okafor'],
  'Search by admission number, whatever the capitals');
select is((select array_agg(full_name order by full_name) from public.students_find(null, '00000000-0000-0000-0000-0000000a0011', 'active')),
  array['Tolu Bello'], 'Filter by class and status (Chidi was withdrawn above)');

-- ---------- Linking parents ----------
select lives_ok($$select public.guardian_link('00000000-0000-0000-0000-0000000a0023', 'Funke Bello', '0800-000-0001', null, 'aunt', false)$$,
  'Linking with a phone number already on file');
select is((select count(*)::int from public.guardian where phone = '+2348000000001'), 1,
  'The same phone number reuses the same parent card (siblings and relatives share one)');

-- ---------- Spreadsheet import (FR-3.4) ----------
select is(jsonb_array_length(public.students_import($$[
    {"row": 2, "admission_no": "PA/010", "full_name": "Ada Eze", "class": "JSS 1A", "p1_name": "Obi Eze", "p1_relationship": "father", "p1_phone": "0803 123"},
    {"row": 3, "admission_no": "PA/001", "full_name": "Copy Bello", "class": "JSS 4A", "p1_name": "Funke Bello", "p1_relationship": "mother", "p1_phone": "08000000001"}
  ]$$::jsonb, 'bad.xlsx', true) -> 'errors'), 3,
  'A bad file reports every problem: short phone, used admission number, unknown class');
select is((select count(*)::int from public.student where admission_no = 'PA/010'), 0,
  'A file with problems saves nothing, even when asked to save');

select is(public.students_import($$[
    {"row": 2, "admission_no": "PA/011", "full_name": "Ada Eze", "class": "jss1a", "gender": "female", "date_of_birth": "2014-03-02",
     "p1_name": "Obi Eze", "p1_relationship": "Father", "p1_phone": "0803 123 4567"},
    {"row": 3, "admission_no": "PA/012", "full_name": "Ike Eze", "class": "JSS 2B",
     "p1_name": "Obi Eze", "p1_relationship": "father", "p1_phone": "+234 803 123 4567",
     "p2_name": "Funke Bello", "p2_relationship": "aunt", "p2_phone": "08000000001"}
  ]$$::jsonb, 'good.xlsx', true) - 'errors',
  '{"students": 2, "new_guardians": 1}'::jsonb,
  'A good file saves every student; brothers and sisters share one new parent, known parents are reused');

select is(jsonb_array_length(public.students_import($$[
    {"row": 2, "admission_no": "PA/020", "full_name": "One Child", "class": "JSS 1A", "p1_name": "Mr One", "p1_relationship": "father", "p1_phone": "0803 555 0000"},
    {"row": 3, "admission_no": "PA/021", "full_name": "Two Child", "class": "JSS 1A", "p1_name": "Mrs Two", "p1_relationship": "mother", "p1_phone": "0803 555 0000"}
  ]$$::jsonb, 'clash.xlsx', false) -> 'errors'), 1,
  'One phone number used for two different parents is reported');
reset role;
select is((select count(*)::int from public.audit_log
            where school_id = '00000000-0000-0000-0000-0000000000aa' and action = 'students_imported'
              and details @> '{"students": 2, "file": "good.xlsx"}'), 1,
  'An import writes one summary line to the audit log');

-- ---------- Parent and student logins only from their record ----------
select pg_temp.act_as('00000000-0000-0000-0000-00000000000a');
select throws_ok($$select public.people_add('00000000-0000-0000-0000-000000000011', 'Loose Parent', 'new-parent@pupil.test', null, 'parent')$$,
  '42501', null, 'A parent account can''t be added without its parent record');
select lives_ok($$select public.people_add_family('00000000-0000-0000-0000-000000000011', 'parent', '00000000-0000-0000-0000-0000000a0032', 'new-parent@pupil.test', null)$$,
  'An admin gives a parent a login from their record');

select * from finish();
rollback;
