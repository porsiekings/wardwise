-- Stage 9: the Today dashboard's numbers match the raw records, failed messages are counted only
-- when nothing reached the parent, parents see their own children's day, the student export is
-- logged, and the owner sees each school's usage as counts only (logged).
begin;

create extension if not exists pgtap with schema extensions;

select plan(16);

insert into platform.schools (id, name, short_name, subdomain, brand_color, tint_color, start_time, late_after, close_time) values
  ('00000000-0000-0000-0000-0000000000aa', 'Today School A', 'Today A', 'today-a', '#065F46', '#ECFDF5', '00:00', '00:01', '23:59'),
  ('00000000-0000-0000-0000-0000000000bb', 'Today School B', 'Today B', 'today-b', '#0A3D8F', '#EAF1FC', '00:00', '00:01', '23:59');

insert into auth.users (id, email, aud, role, created_at) values
  ('00000000-0000-0000-0000-00000000000a', 'admin-a@today.test', 'authenticated', 'authenticated', now()),
  ('00000000-0000-0000-0000-00000000000b', 'teacher-a@today.test', 'authenticated', 'authenticated', now()),
  ('00000000-0000-0000-0000-00000000000c', 'gate-a@today.test', 'authenticated', 'authenticated', now()),
  ('00000000-0000-0000-0000-00000000000d', 'parent-a@today.test', 'authenticated', 'authenticated', now()),
  ('00000000-0000-0000-0000-00000000000e', 'admin-b@today.test', 'authenticated', 'authenticated', now()),
  ('00000000-0000-0000-0000-00000000000f', 'owner@today.test', 'authenticated', 'authenticated', now());
insert into platform.owners (user_id, full_name) values ('00000000-0000-0000-0000-00000000000f', 'Test Owner');
insert into public.school_member (school_id, user_id, full_name, email, role, must_change_password) values
  ('00000000-0000-0000-0000-0000000000aa', '00000000-0000-0000-0000-00000000000a', 'Ada Admin', 'admin-a@today.test', 'school_admin', false),
  ('00000000-0000-0000-0000-0000000000aa', '00000000-0000-0000-0000-00000000000b', 'Tobi Teacher', 'teacher-a@today.test', 'teacher', false),
  ('00000000-0000-0000-0000-0000000000aa', '00000000-0000-0000-0000-00000000000c', 'Gbenga Gate', 'gate-a@today.test', 'gate_officer', false),
  ('00000000-0000-0000-0000-0000000000bb', '00000000-0000-0000-0000-00000000000e', 'Bola Admin', 'admin-b@today.test', 'school_admin', false);

insert into public.student (id, school_id, admission_no, full_name) values
  ('00000000-0000-0000-0000-0000000a0021', '00000000-0000-0000-0000-0000000000aa', 'TA/001', 'Tolu Bello'),
  ('00000000-0000-0000-0000-0000000a0022', '00000000-0000-0000-0000-0000000000aa', 'TA/002', 'Femi Bello'),
  ('00000000-0000-0000-0000-0000000a0023', '00000000-0000-0000-0000-0000000000aa', 'TA/003', 'Kemi Ade');
insert into public.guardian (id, school_id, full_name, phone, consent_on, consent_method) values
  ('00000000-0000-0000-0000-0000000a0031', '00000000-0000-0000-0000-0000000000aa', 'Funke Bello', '+2348000000701', '2026-09-01', 'paper form'),
  ('00000000-0000-0000-0000-0000000a0033', '00000000-0000-0000-0000-0000000000aa', 'Yemi Ade', '+2348000000703', null, null);
insert into public.student_guardian (school_id, student_id, guardian_id, relationship, is_primary) values
  ('00000000-0000-0000-0000-0000000000aa', '00000000-0000-0000-0000-0000000a0021', '00000000-0000-0000-0000-0000000a0031', 'mother', true),
  ('00000000-0000-0000-0000-0000000000aa', '00000000-0000-0000-0000-0000000a0022', '00000000-0000-0000-0000-0000000a0031', 'mother', true),
  ('00000000-0000-0000-0000-0000000000aa', '00000000-0000-0000-0000-0000000a0023', '00000000-0000-0000-0000-0000000a0033', 'father', true);
insert into public.school_member (school_id, user_id, full_name, phone, role, guardian_id, must_change_password) values
  ('00000000-0000-0000-0000-0000000000aa', '00000000-0000-0000-0000-00000000000d', 'Funke Bello', '+2348000000701', 'parent', '00000000-0000-0000-0000-0000000a0031', false);

-- Today: Tolu came in late (an hour ago); Femi came and went; Kemi hasn't come.
insert into public.attendance_event (school_id, student_id, kind, at, method, gate, manual_reason, is_late) values
  ('00000000-0000-0000-0000-0000000000aa', '00000000-0000-0000-0000-0000000a0021', 'in', now() - interval '1 minute', 'manual', 'Side gate', 'forgot_card', true),
  ('00000000-0000-0000-0000-0000000000aa', '00000000-0000-0000-0000-0000000a0022', 'in', now() - interval '3 minutes', 'manual', 'Main gate', 'forgot_card', false),
  ('00000000-0000-0000-0000-0000000000aa', '00000000-0000-0000-0000-0000000a0022', 'out', now() - interval '2 minutes', 'manual', 'Main gate', 'forgot_card', false);

-- Messages today: one failed WhatsApp whose SMS got through (not a failure for the office), one
-- failed with nothing else (a failure), and one still waiting.
insert into public.message (id, school_id, guardian_id, student_id, kind, channel, to_phone, body, day, status) values
  ('00000000-0000-0000-0000-0000000a0041', '00000000-0000-0000-0000-0000000000aa', '00000000-0000-0000-0000-0000000a0031', '00000000-0000-0000-0000-0000000a0021',
   'check_in', 'whatsapp', '+2348000000701', 'x', platform.school_today('00000000-0000-0000-0000-0000000000aa'), 'failed'),
  ('00000000-0000-0000-0000-0000000a0042', '00000000-0000-0000-0000-0000000000aa', '00000000-0000-0000-0000-0000000a0031', '00000000-0000-0000-0000-0000000a0022',
   'check_in', 'whatsapp', '+2348000000701', 'x', platform.school_today('00000000-0000-0000-0000-0000000000aa'), 'failed'),
  ('00000000-0000-0000-0000-0000000a0043', '00000000-0000-0000-0000-0000000000aa', '00000000-0000-0000-0000-0000000a0031', '00000000-0000-0000-0000-0000000a0022',
   'check_out', 'whatsapp', '+2348000000701', 'x', platform.school_today('00000000-0000-0000-0000-0000000000aa'), 'queued');
insert into public.message (school_id, guardian_id, student_id, kind, channel, to_phone, body, day, status, fallback_of) values
  ('00000000-0000-0000-0000-0000000000aa', '00000000-0000-0000-0000-0000000a0031', '00000000-0000-0000-0000-0000000a0021',
   'check_in', 'sms', '+2348000000701', 'x', platform.school_today('00000000-0000-0000-0000-0000000000aa'), 'delivered', '00000000-0000-0000-0000-0000000a0041');

create function pg_temp.act_as(p_user uuid) returns void language plpgsql as $$
begin
  execute 'reset role';
  perform set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated', 'aal', 'aal2')::text, true);
  execute 'set local role authenticated';
end $$;
grant execute on function pg_temp.act_as(uuid) to authenticated;

-- ---------- The Today dashboard (FR-14.1) ----------
create temp table expected on commit drop as
  select platform.is_school_day('00000000-0000-0000-0000-0000000000aa', platform.school_today('00000000-0000-0000-0000-0000000000aa')) as school_day;
grant select on expected to authenticated;
select pg_temp.act_as('00000000-0000-0000-0000-00000000000a');
select is((select in_school || ' ' || left_school || ' ' || late || ' ' || not_arrived || ' ' || manual from public.today_overview()),
  '1 1 1 1 3', 'In school 1, gone home 1, late 1, not in yet 1, manual entries 3: matching the gate records');
select is((select failed_messages from public.today_overview()), 1,
  'Only a message that reached nobody counts as failed (not one whose SMS got through)');
select is((select waiting_messages from public.today_overview()), 1, 'Messages still waiting are counted');
select is((select last_scan_gate from public.today_overview()), 'Side gate', 'The latest scan and its gate are shown');
select is((select school_day from public.today_overview()), (select school_day from expected),
  'It says whether today is a school day');

-- ---------- Student export (FR-14.3) ----------
select is((select count(*)::int from public.students_export(null, 'active')), 3, 'The export lists every student at school');
select is((select parent_phone || ' ' || consent from public.students_export(null, 'active') where admission_no = 'TA/001'),
  '+2348000000701 paper form, 2026-09-01', 'Each line has the main parent, their phone and consent');
select is((select consent from public.students_export(null, 'active') where admission_no = 'TA/003'), 'Not recorded',
  'Missing consent is shown plainly');
reset role;
select is((select count(*)::int from public.audit_log where school_id = '00000000-0000-0000-0000-0000000000aa' and action = 'students_exported'), 3,
  'Every export is in the audit log (three above)');

-- ---------- A parent's day (flow 7.4) ----------
select pg_temp.act_as('00000000-0000-0000-0000-00000000000d');
select is((select array_agg(full_name || ':' || state order by full_name) from public.my_family_today()),
  array['Femi Bello:out', 'Tolu Bello:in'], 'A parent sees only their own children, and where each is today');
select is((select late from public.my_family_today() where full_name = 'Tolu Bello'), true, 'And whether they were late');

-- ---------- Who may see what ----------
select pg_temp.act_as('00000000-0000-0000-0000-00000000000b');
select throws_ok($$select * from public.today_overview()$$, '42501', null, 'A teacher can''t open the school''s Today dashboard');
select pg_temp.act_as('00000000-0000-0000-0000-00000000000c');
select throws_ok($$select * from public.students_export(null, 'active')$$, '42501', null, 'A gate officer can''t export the student list');
select pg_temp.act_as('00000000-0000-0000-0000-00000000000e');
select is((select in_school from public.today_overview()), 0, 'Another school''s admin sees only their own school''s numbers');
select throws_ok($$select * from public.console_school_usage('00000000-0000-0000-0000-0000000000aa')$$, '42501', null,
  'Only the platform owner sees a school''s usage');

-- ---------- The owner's view of usage ----------
select pg_temp.act_as('00000000-0000-0000-0000-00000000000f');
select is((select students || ' ' || scans_this_month || ' ' || staff from public.console_school_usage('00000000-0000-0000-0000-0000000000aa')),
  '3 3 3', 'The owner sees counts: 3 students, 3 scans this month, 3 staff');

select * from finish();
rollback;
