-- Stage 8: attendance worked out from the gate records, school days and holidays, excused
-- absences, report totals, repeat lists, automatic absence alerts, and who may see what.
begin;

create extension if not exists pgtap with schema extensions;

select plan(23);

-- Times as Samdeb's: late after 7:45, close 4:00 pm.
insert into platform.schools (id, name, short_name, subdomain, brand_color, tint_color, start_time, late_after, close_time) values
  ('00000000-0000-0000-0000-0000000000aa', 'Register School A', 'Reg A', 'reg-a', '#065F46', '#ECFDF5', '07:30', '07:45', '16:00'),
  ('00000000-0000-0000-0000-0000000000bb', 'Register School B', 'Reg B', 'reg-b', '#0A3D8F', '#EAF1FC', '07:30', '07:45', '16:00');
-- Only this test's school runs automatic alerts during the test (all rolled back).
update platform.schools set absence_auto_send = false where id <> '00000000-0000-0000-0000-0000000000aa';

insert into auth.users (id, email, aud, role, created_at) values
  ('00000000-0000-0000-0000-00000000000a', 'admin-a@reg.test', 'authenticated', 'authenticated', now()),
  ('00000000-0000-0000-0000-00000000000b', 'teacher-a@reg.test', 'authenticated', 'authenticated', now()),
  ('00000000-0000-0000-0000-00000000000d', 'parent-a@reg.test', 'authenticated', 'authenticated', now()),
  ('00000000-0000-0000-0000-00000000000e', 'admin-b@reg.test', 'authenticated', 'authenticated', now());
insert into public.school_member (school_id, user_id, full_name, email, role, must_change_password) values
  ('00000000-0000-0000-0000-0000000000aa', '00000000-0000-0000-0000-00000000000a', 'Ada Admin', 'admin-a@reg.test', 'school_admin', false),
  ('00000000-0000-0000-0000-0000000000aa', '00000000-0000-0000-0000-00000000000b', 'Tobi Teacher', 'teacher-a@reg.test', 'teacher', false),
  ('00000000-0000-0000-0000-0000000000bb', '00000000-0000-0000-0000-00000000000e', 'Bola Admin', 'admin-b@reg.test', 'school_admin', false);

-- Term 1 holds the fixed test week (2 to 6 November 2026); term 2 always holds "today".
insert into public.academic_year (id, school_id, name, starts_on, ends_on, is_current) values
  ('00000000-0000-0000-0000-0000000f0001', '00000000-0000-0000-0000-0000000000aa', '2026/2027', '2026-01-01', '2035-12-31', true);
insert into public.term (school_id, academic_year_id, number, starts_on, ends_on) values
  ('00000000-0000-0000-0000-0000000000aa', '00000000-0000-0000-0000-0000000f0001', 1, '2026-09-07', '2026-12-11'),
  ('00000000-0000-0000-0000-0000000000aa', '00000000-0000-0000-0000-0000000f0001', 2, current_date - 60, current_date + 60);
insert into public.class (id, school_id, academic_year_id, level, arm, class_teacher_id) values
  ('00000000-0000-0000-0000-0000000f0011', '00000000-0000-0000-0000-0000000000aa', '00000000-0000-0000-0000-0000000f0001', 'jss1', 'A', '00000000-0000-0000-0000-00000000000b'),
  ('00000000-0000-0000-0000-0000000f0012', '00000000-0000-0000-0000-0000000000aa', '00000000-0000-0000-0000-0000000f0001', 'jss2', 'A', null);
insert into public.student (id, school_id, admission_no, full_name, class_id) values
  ('00000000-0000-0000-0000-0000000f0021', '00000000-0000-0000-0000-0000000000aa', 'RA/001', 'Ada Bello', '00000000-0000-0000-0000-0000000f0011'),
  ('00000000-0000-0000-0000-0000000f0022', '00000000-0000-0000-0000-0000000000aa', 'RA/002', 'Bayo Okoro', '00000000-0000-0000-0000-0000000f0012'),
  ('00000000-0000-0000-0000-0000000f0023', '00000000-0000-0000-0000-0000000000aa', 'RA/003', 'Carl Eze', '00000000-0000-0000-0000-0000000f0011');
insert into public.guardian (id, school_id, full_name, phone, consent_on, consent_method) values
  ('00000000-0000-0000-0000-0000000f0031', '00000000-0000-0000-0000-0000000000aa', 'Funke Bello', '+2348000000601', current_date, 'paper form'),
  ('00000000-0000-0000-0000-0000000f0033', '00000000-0000-0000-0000-0000000000aa', 'Nkem Eze', '+2348000000603', current_date, 'paper form');
insert into public.student_guardian (school_id, student_id, guardian_id, relationship, is_primary) values
  ('00000000-0000-0000-0000-0000000000aa', '00000000-0000-0000-0000-0000000f0021', '00000000-0000-0000-0000-0000000f0031', 'mother', true),
  ('00000000-0000-0000-0000-0000000000aa', '00000000-0000-0000-0000-0000000f0023', '00000000-0000-0000-0000-0000000f0033', 'mother', true);
insert into public.school_member (school_id, user_id, full_name, phone, role, guardian_id, must_change_password) values
  ('00000000-0000-0000-0000-0000000000aa', '00000000-0000-0000-0000-00000000000d', 'Funke Bello', '+2348000000601', 'parent', '00000000-0000-0000-0000-0000000f0031', false);

-- Wednesday 4 November is a holiday.
insert into public.non_school_day (school_id, day, name) values ('00000000-0000-0000-0000-0000000000aa', '2026-11-04', 'Test holiday');

-- Gate records for the test week (written directly, as if scanned then).
create function pg_temp.entry(p_student uuid, p_kind text, p_at text, p_late boolean default false, p_early boolean default false)
returns uuid language sql as $$
  insert into public.attendance_event (school_id, student_id, kind, at, method, gate, manual_reason, is_late, left_early)
  values ('00000000-0000-0000-0000-0000000000aa', p_student, p_kind, (p_at || ' Africa/Lagos')::timestamptz,
          'manual', 'Main gate', 'forgot_card', p_late, p_early)
  returning id
$$;
select pg_temp.entry('00000000-0000-0000-0000-0000000f0021', 'in', '2026-11-02 07:30');
select pg_temp.entry('00000000-0000-0000-0000-0000000f0021', 'out', '2026-11-02 16:05');
select pg_temp.entry('00000000-0000-0000-0000-0000000f0021', 'in', '2026-11-03 08:02', true);
select pg_temp.entry('00000000-0000-0000-0000-0000000f0021', 'in', '2026-11-05 07:40');
select pg_temp.entry('00000000-0000-0000-0000-0000000f0021', 'out', '2026-11-05 12:00', false, true);
-- Bayo's only entry was a mistake, cancelled by the office.
insert into public.attendance_correction (school_id, event_id, reason)
  select '00000000-0000-0000-0000-0000000000aa', pg_temp.entry('00000000-0000-0000-0000-0000000f0022', 'in', '2026-11-03 07:35'), 'Wrong student';

create function pg_temp.act_as(p_user uuid) returns void language plpgsql as $$
begin
  execute 'reset role';
  perform set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated', 'aal', 'aal2')::text, true);
  execute 'set local role authenticated';
end $$;
grant execute on function pg_temp.act_as(uuid) to authenticated;

-- ---------- School days (FR-15.2) ----------
select ok(platform.is_school_day('00000000-0000-0000-0000-0000000000aa', '2026-11-02'), 'A weekday in a term is a school day');
select ok(not platform.is_school_day('00000000-0000-0000-0000-0000000000aa', '2026-11-07'), 'A Saturday isn''t');
select ok(not platform.is_school_day('00000000-0000-0000-0000-0000000000aa', '2026-11-04'), 'A holiday isn''t');
select ok(not platform.is_school_day('00000000-0000-0000-0000-0000000000aa', '2026-08-05'), 'A weekday outside every term isn''t');

-- ---------- Daily marks, worked out from the gate records (FR-7.1) ----------
select pg_temp.act_as('00000000-0000-0000-0000-00000000000a');
select lives_ok($$select public.excused_absence_set('00000000-0000-0000-0000-0000000f0021', '2026-11-06', '2026-11-06', 'Sick, mother called')$$,
  'An admin excuses an absence with a reason');
select is((select array_agg(status order by day) from public.attendance_days('2026-11-02', '2026-11-08', null, '00000000-0000-0000-0000-0000000f0021')),
  array['present', 'late', 'present', 'excused'],
  'Monday present, Tuesday late, Wednesday a holiday (not counted), Thursday present, Friday excused; no weekend');
select is((select left_early from public.attendance_days('2026-11-05', '2026-11-05', null, '00000000-0000-0000-0000-0000000f0021')), true,
  'Leaving before closing time is noted');
select is((select excused_reason from public.attendance_days('2026-11-06', '2026-11-06', null, '00000000-0000-0000-0000-0000000f0021')),
  'Sick, mother called', 'The excuse''s reason is shown');
select is((select array_agg(distinct status) from public.attendance_days('2026-11-02', '2026-11-06', null, '00000000-0000-0000-0000-0000000f0022')),
  array['absent'], 'A cancelled entry doesn''t count: Bayo was absent every day');
select is((select manual from public.attendance_days('2026-11-02', '2026-11-02', null, '00000000-0000-0000-0000-0000000f0021')), true,
  'Manual entries are always shown (section 8)');

-- ---------- Totals (FR-7.3, FR-7.7) ----------
select is((select school_days || ' ' || present || ' ' || late || ' ' || absent || ' ' || excused || ' ' || left_early || ' ' || rate
           from public.attendance_summary('2026-11-02', '2026-11-08', null, '00000000-0000-0000-0000-0000000f0021')),
  '4 3 1 0 1 1 75.0', 'Totals: 4 school days, 3 attended (1 late), 1 excused, 1 early leave: 75%');
select is((select present from public.attendance_summary('2026-11-02', '2026-11-08', null, '00000000-0000-0000-0000-0000000f0021')),
  (select count(distinct (e.at at time zone 'Africa/Lagos')::date)::int from public.attendance_event e
    where e.student_id = '00000000-0000-0000-0000-0000000f0021' and e.kind = 'in'
      and not exists (select 1 from public.attendance_correction x where x.event_id = e.id)),
  'The report matches the raw gate records (PRD section 18)');
select ok((select count(*) from public.attendance_weekly('2026-11-02', '2026-11-06', null)) = 1, 'The weekly trend has one line for the week');

-- ---------- Repeat lists (FR-7.4) ----------
select ok((select 'Carl Eze' = any (array_agg(full_name)) from public.attendance_repeat(4, 3, null)),
  'A student absent 3 or more times in 4 weeks is on the repeat absentees list');

-- ---------- Who may see attendance ----------
select pg_temp.act_as('00000000-0000-0000-0000-00000000000b');
select is((select array_agg(distinct full_name order by full_name) from public.attendance_days('2026-11-02', '2026-11-06', null, null)),
  array['Ada Bello', 'Carl Eze'], 'A teacher sees their own class only');
select throws_ok($$select * from public.attendance_days('2026-11-02', '2026-11-06', '00000000-0000-0000-0000-0000000f0012', null)$$,
  '42501', null, 'A teacher can''t open another class''s attendance');
select pg_temp.act_as('00000000-0000-0000-0000-00000000000d');
select throws_ok($$select * from public.attendance_summary('2026-11-02', '2026-11-06', null, null)$$, '42501', null,
  'A parent can''t open school attendance reports');
select pg_temp.act_as('00000000-0000-0000-0000-00000000000e');
select is((select count(*)::int from public.attendance_days('2026-11-02', '2026-11-06', null, null)
           where student_id in ('00000000-0000-0000-0000-0000000f0021', '00000000-0000-0000-0000-0000000f0022')), 0,
  'Another school''s admin sees none of this school''s attendance');

-- ---------- Automatic absence alerts ----------
reset role;
update platform.schools set absence_auto_send = true, absence_alert_time = '00:00' where id = '00000000-0000-0000-0000-0000000000aa';
select is(platform.absence_alerts_auto(),
  case when platform.is_school_day('00000000-0000-0000-0000-0000000000aa', platform.school_today('00000000-0000-0000-0000-0000000000aa')) then 1 else 0 end,
  'Automatic alerts run once the alert time has passed, on school days only');
select is(platform.absence_alerts_auto(), 0, 'They run only once a day');
select is((select count(*)::int from cron.job where jobname = 'wardwise-absence-alerts'), 1, 'The every-5-minutes job is set up');

-- ---------- Never on a holiday ----------
insert into public.non_school_day (school_id, day, name)
  values ('00000000-0000-0000-0000-0000000000aa', platform.school_today('00000000-0000-0000-0000-0000000000aa'), 'Holiday today')
  on conflict do nothing;
select pg_temp.act_as('00000000-0000-0000-0000-00000000000a');
select is(public.absence_alerts_due(), 0, 'On a holiday nobody is due an absence alert');
select is(public.absence_alerts_send(), 0, 'And none is sent');

select * from finish();
rollback;
