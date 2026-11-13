-- Stage 6: the gate. Every result the gate screen can show, the duplicate window, re-entry,
-- late, manual reasons, corrections, early dismissal, day passes, who may scan, and that
-- another school's card is refused exactly like a made-up code.
begin;

create extension if not exists pgtap with schema extensions;

select plan(45);

-- Times are set relative to the school's clock right now, so the tests pass at any hour.
insert into platform.schools (id, name, short_name, subdomain, brand_color, tint_color) values
  ('00000000-0000-0000-0000-0000000000aa', 'Gate School A', 'Gate A', 'gate-a', '#065F46', '#ECFDF5'),
  ('00000000-0000-0000-0000-0000000000bb', 'Gate School B', 'Gate B', 'gate-b', '#0A3D8F', '#EAF1FC');

insert into auth.users (id, email, aud, role, created_at) values
  ('00000000-0000-0000-0000-00000000000a', 'admin-a@gate.test', 'authenticated', 'authenticated', now()),
  ('00000000-0000-0000-0000-00000000000b', 'teacher-a@gate.test', 'authenticated', 'authenticated', now()),
  ('00000000-0000-0000-0000-00000000000c', 'gate-a@gate.test', 'authenticated', 'authenticated', now()),
  ('00000000-0000-0000-0000-00000000000d', 'parent-a@gate.test', 'authenticated', 'authenticated', now()),
  ('00000000-0000-0000-0000-00000000000e', 'gate-b@gate.test', 'authenticated', 'authenticated', now()),
  ('00000000-0000-0000-0000-00000000000f', 'student-a@gate.test', 'authenticated', 'authenticated', now());

insert into public.school_member (school_id, user_id, full_name, email, role, must_change_password) values
  ('00000000-0000-0000-0000-0000000000aa', '00000000-0000-0000-0000-00000000000a', 'Ada Admin', 'admin-a@gate.test', 'school_admin', false),
  ('00000000-0000-0000-0000-0000000000aa', '00000000-0000-0000-0000-00000000000b', 'Tobi Teacher', 'teacher-a@gate.test', 'teacher', false),
  ('00000000-0000-0000-0000-0000000000aa', '00000000-0000-0000-0000-00000000000c', 'Gbenga Gate', 'gate-a@gate.test', 'gate_officer', false),
  ('00000000-0000-0000-0000-0000000000bb', '00000000-0000-0000-0000-00000000000e', 'Bisi Gate', 'gate-b@gate.test', 'gate_officer', false);

insert into public.academic_year (id, school_id, name, starts_on, ends_on, is_current) values
  ('00000000-0000-0000-0000-0000000d0001', '00000000-0000-0000-0000-0000000000aa', '2026/2027', '2026-09-07', '2027-07-23', true),
  ('00000000-0000-0000-0000-0000000d0002', '00000000-0000-0000-0000-0000000000bb', '2026/2027', '2026-09-07', '2027-07-23', true);
insert into public.class (id, school_id, academic_year_id, level, arm, class_teacher_id) values
  ('00000000-0000-0000-0000-0000000d0011', '00000000-0000-0000-0000-0000000000aa', '00000000-0000-0000-0000-0000000d0001', 'jss1', 'A', '00000000-0000-0000-0000-00000000000b'),
  ('00000000-0000-0000-0000-0000000d0012', '00000000-0000-0000-0000-0000000000aa', '00000000-0000-0000-0000-0000000d0001', 'jss2', 'A', null);
insert into public.student (id, school_id, admission_no, full_name, class_id, status) values
  ('00000000-0000-0000-0000-0000000d0021', '00000000-0000-0000-0000-0000000000aa', 'GA/001', 'Tolu Bello', '00000000-0000-0000-0000-0000000d0011', 'active'),
  ('00000000-0000-0000-0000-0000000d0022', '00000000-0000-0000-0000-0000000000aa', 'GA/002', 'Femi Bello', '00000000-0000-0000-0000-0000000d0012', 'active'),
  ('00000000-0000-0000-0000-0000000d0023', '00000000-0000-0000-0000-0000000000aa', 'GA/003', 'Gone Student', '00000000-0000-0000-0000-0000000d0011', 'withdrawn'),
  ('00000000-0000-0000-0000-0000000d0024', '00000000-0000-0000-0000-0000000000aa', 'GA/004', 'Kemi Ade', '00000000-0000-0000-0000-0000000d0012', 'active'),
  ('00000000-0000-0000-0000-0000000d0025', '00000000-0000-0000-0000-0000000000aa', 'GA/005', 'Bayo Ade', '00000000-0000-0000-0000-0000000d0012', 'active'),
  ('00000000-0000-0000-0000-0000000d0026', '00000000-0000-0000-0000-0000000000aa', 'GA/006', 'Sade Obi', '00000000-0000-0000-0000-0000000d0012', 'active'),
  ('00000000-0000-0000-0000-0000000d0027', '00000000-0000-0000-0000-0000000000aa', 'GA/007', 'Uche Eze', '00000000-0000-0000-0000-0000000d0012', 'active'),
  ('00000000-0000-0000-0000-0000000d0029', '00000000-0000-0000-0000-0000000000bb', 'GB/001', 'Other School Pupil', null, 'active');
insert into public.guardian (id, school_id, full_name, phone) values
  ('00000000-0000-0000-0000-0000000d0031', '00000000-0000-0000-0000-0000000000aa', 'Funke Bello', '+2348000000001');
insert into public.student_guardian (school_id, student_id, guardian_id, relationship, is_primary) values
  ('00000000-0000-0000-0000-0000000000aa', '00000000-0000-0000-0000-0000000d0021', '00000000-0000-0000-0000-0000000d0031', 'mother', true);
insert into public.school_member (school_id, user_id, full_name, phone, role, guardian_id, must_change_password) values
  ('00000000-0000-0000-0000-0000000000aa', '00000000-0000-0000-0000-00000000000d', 'Funke Bello', '+2348000000001', 'parent', '00000000-0000-0000-0000-0000000d0031', false);
insert into public.school_member (school_id, user_id, full_name, email, role, student_id, must_change_password) values
  ('00000000-0000-0000-0000-0000000000aa', '00000000-0000-0000-0000-00000000000f', 'Femi Bello', 'student-a@gate.test', 'student', '00000000-0000-0000-0000-0000000d0022', false);

-- Cards with known codes (24 letters from the card alphabet).
insert into public.card_token (school_id, student_id, token) values
  ('00000000-0000-0000-0000-0000000000aa', '00000000-0000-0000-0000-0000000d0021', 'TAAAAAAAAAAAAAAAAAAAAAAA'),
  ('00000000-0000-0000-0000-0000000000aa', '00000000-0000-0000-0000-0000000d0022', 'FAAAAAAAAAAAAAAAAAAAAAAA'),
  ('00000000-0000-0000-0000-0000000000aa', '00000000-0000-0000-0000-0000000d0023', 'GAAAAAAAAAAAAAAAAAAAAAAA'),
  ('00000000-0000-0000-0000-0000000000aa', '00000000-0000-0000-0000-0000000d0024', 'KAAAAAAAAAAAAAAAAAAAAAAA'),
  ('00000000-0000-0000-0000-0000000000aa', '00000000-0000-0000-0000-0000000d0025', 'BAAAAAAAAAAAAAAAAAAAAAAA'),
  ('00000000-0000-0000-0000-0000000000aa', '00000000-0000-0000-0000-0000000d0027', 'UAAAAAAAAAAAAAAAAAAAAAAA'),
  ('00000000-0000-0000-0000-0000000000bb', '00000000-0000-0000-0000-0000000d0029', 'QAAAAAAAAAAAAAAAAAAAAAAA');
update public.card_token set status = 'blocked', blocked_at = now(), blocked_reason = 'lost'
 where token = 'KAAAAAAAAAAAAAAAAAAAAAAA';

create function pg_temp.act_as(p_user uuid) returns void language plpgsql as $$
begin
  execute 'reset role';
  perform set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated', 'aal', 'aal2')::text, true);
  execute 'set local role authenticated';
end $$;
grant execute on function pg_temp.act_as(uuid) to authenticated;

-- An entry from the past, as if scanned earlier today (the gate itself only records "now").
create function pg_temp.earlier(p_student uuid, p_kind text, p_minutes int) returns void language sql as $$
  insert into public.attendance_event (school_id, student_id, kind, at, method, gate, card_id)
  select '00000000-0000-0000-0000-0000000000aa', p_student, p_kind, now() - make_interval(mins => p_minutes),
         'scanner', 'Main gate', (select id from public.card_token where student_id = p_student and status = 'active')
$$;

create function pg_temp.scan(p_code text, p_confirm boolean default false) returns jsonb language sql as $$
  select public.gate_scan(p_code, 'scanner', 'Main gate', p_confirm)
$$;
grant execute on function pg_temp.scan(text, boolean) to authenticated;

-- ---------- Not ready until the school's times are set ----------
select pg_temp.act_as('00000000-0000-0000-0000-00000000000c');
select is((select ready from public.gate_status()), false, 'The gate is not ready while the school''s times are empty');
select is(pg_temp.scan('TAAAAAAAAAAAAAAAAAAAAAAA')->>'state', 'not_ready', 'A scan before the times are set says the gate is not ready');

-- An admin sets times: late was 1 minute ago, closing is in 2 hours (on the school's clock).
select pg_temp.act_as('00000000-0000-0000-0000-00000000000a');
select throws_ok($$select public.school_times_set('09:00', '08:00', '15:00', 30)$$, '23514', null,
  'The late time can''t be before the start time');
select lives_ok($$select public.school_times_set(
    least(((now() at time zone 'Africa/Lagos') - interval '2 minutes')::time, '23:00'::time),
    least(((now() at time zone 'Africa/Lagos') - interval '1 minute')::time, '23:00'::time),
    '23:59:59', 30)$$,
  'An admin sets the school''s start, late and close times');
select pg_temp.act_as('00000000-0000-0000-0000-00000000000c');
select is((select ready from public.gate_status()), true, 'Now the gate is ready');

-- ---------- Check in, late, duplicate, check out ----------
select is(pg_temp.scan('taaa aaaa aaaa aaaa aaaa aaaa')->>'state', 'checked_in',
  'A working card checks in (small letters and spaces from a scanner are fine)');
select is((select is_late from public.gate_recent() limit 1), true,
  'A first arrival after the late time is marked late (FR-5.4)');
select is(pg_temp.scan('TAAAAAAAAAAAAAAAAAAAAAAA')->>'state', 'duplicate',
  'The same card again within 30 seconds is ignored with a message (FR-5.6)');
select is((select count(*)::int from public.gate_recent()), 1, 'The ignored scan records nothing');

-- Femi checked in 10 minutes ago; now he leaves before closing time without being cleared.
reset role;
select pg_temp.earlier('00000000-0000-0000-0000-0000000d0022', 'in', 10);
select pg_temp.act_as('00000000-0000-0000-0000-00000000000c');
create temp table femi_out on commit drop as select pg_temp.scan('FAAAAAAAAAAAAAAAAAAAAAAA') r;
select is((select r->>'state' from femi_out), 'checked_out', 'A scan after checking in records a check-out (FR-5.3)');
select is((select (r->>'left_early')::boolean and not (r->>'cleared')::boolean from femi_out), true,
  'Leaving before closing time without clearance is flagged for the officer');
select is((select (r->'student'->>'name') || ', ' || (r->'student'->>'class') from femi_out), 'Femi Bello, JSS 2A',
  'The result shows the student''s name and class');
select is((select (r->'student') ? 'admission_no' or (r->'student') ? 'phone' from femi_out), false,
  'The gate is never given the admission number or parents'' details');

-- ---------- Already left: confirm re-entry (section 8) ----------
reset role;
select pg_temp.earlier('00000000-0000-0000-0000-0000000d0025', 'in', 120);
select pg_temp.earlier('00000000-0000-0000-0000-0000000d0025', 'out', 60);
select pg_temp.act_as('00000000-0000-0000-0000-00000000000c');
select is(pg_temp.scan('BAAAAAAAAAAAAAAAAAAAAAAA')->>'state', 'confirm_reentry',
  'A scan after leaving asks the officer to confirm re-entry');
select is((select count(*)::int from public.gate_recent() where full_name = 'Bayo Ade'), 2,
  'Asking records nothing');
select is(pg_temp.scan('BAAAAAAAAAAAAAAAAAAAAAAA', true)->>'state', 'checked_in', 'Confirming checks the student back in');
select is((select is_late from public.gate_recent() where full_name = 'Bayo Ade' order by at desc limit 1), false,
  'Coming back in is not "late": only the first arrival counts');

-- ---------- Red results ----------
select is(pg_temp.scan('KAAAAAAAAAAAAAAAAAAAAAAA')->>'state', 'card_disabled', 'A blocked card is refused as disabled');
select is(pg_temp.scan('GAAAAAAAAAAAAAAAAAAAAAAA')->>'state', 'not_active', 'A student who has left the school is refused');
select is(pg_temp.scan('ZZZZZZZZZZZZZZZZZZZZZZZZ')::text, '{"state": "not_recognised"}',
  'An unknown code is not recognised');
select is(pg_temp.scan('QAAAAAAAAAAAAAAAAAAAAAAA')::text, '{"state": "not_recognised"}',
  'Another school''s real card gets exactly the same answer as a made-up code (DECISIONS item 6)');
select is(pg_temp.scan('https://evil.example/x')::text, '{"state": "not_recognised"}', 'Any other text is not recognised');

-- ---------- Manual entries (FR-5.7) ----------
select throws_ok($$select public.gate_manual('00000000-0000-0000-0000-0000000d0024', null, null, 'Main gate')$$, '23514',
  'Choose why this is a manual entry.', 'A manual entry needs a reason');
select throws_ok($$select public.gate_manual('00000000-0000-0000-0000-0000000d0024', 'other', '', 'Main gate')$$, '23514',
  'Say briefly why this is a manual entry.', '"Other" needs a note');
select is(public.gate_manual('00000000-0000-0000-0000-0000000d0024', 'forgot_card', null, 'Side gate')->>'state', 'checked_in',
  'A student found by search is checked in by hand, even with a blocked card');
select is((select array_agg(full_name) from public.gate_search('ade')), array['Bayo Ade', 'Kemi Ade', 'Sade Obi'],
  'Search finds students at school by any part of their name');
select is((select today from public.gate_search('Kemi')), 'in', 'Search shows where the student is today');
select is((select count(*)::int from public.gate_search('Gone')), 0, 'Search leaves out students who have left');
select is((select count(*)::int from public.gate_search('Other School')), 0, 'Search never finds another school''s students');

-- ---------- Day passes (FR-4.5) ----------
select pg_temp.act_as('00000000-0000-0000-0000-00000000000a');
create temp table pass on commit drop as select * from public.day_pass_issue('00000000-0000-0000-0000-0000000d0026');
grant select on pass to authenticated;
select pg_temp.act_as('00000000-0000-0000-0000-00000000000c');
select is(pg_temp.scan((select token from pass))->>'state', 'checked_in', 'A day pass works at the gate on its day');
reset role;
insert into public.day_pass (school_id, student_id, token, valid_on) values
  ('00000000-0000-0000-0000-0000000000aa', '00000000-0000-0000-0000-0000000d0024', 'PAAAAAAAAAAAAAAAAAAAAAAA', current_date - 1);
select pg_temp.act_as('00000000-0000-0000-0000-00000000000c');
select is(pg_temp.scan('PAAAAAAAAAAAAAAAAAAAAAAA')->>'state', 'pass_expired', 'Yesterday''s day pass no longer works');

-- ---------- Early dismissal and corrections (FR-5.11, FR-5.13) ----------
-- Uche came in 30 minutes ago; a "check-out" 20 minutes ago was a mistake.
reset role;
select pg_temp.earlier('00000000-0000-0000-0000-0000000d0027', 'in', 30);
select pg_temp.earlier('00000000-0000-0000-0000-0000000d0027', 'out', 20);
create temp table wrong_out on commit drop as
  select id from public.attendance_event where student_id = '00000000-0000-0000-0000-0000000d0027' and kind = 'out';
grant select on wrong_out to authenticated;
select pg_temp.act_as('00000000-0000-0000-0000-00000000000a');
select lives_ok($$select public.early_dismissal_set('00000000-0000-0000-0000-0000000d0027', 'Dentist at 2 pm')$$,
  'An admin clears a student to leave early today');
select lives_ok($$select public.gate_correct((select id from wrong_out), 'Scanned by mistake')$$,
  'An admin cancels a wrong entry with a reason');
select throws_ok($$select public.gate_correct((select id from wrong_out), 'Again')$$, '23505',
  'This entry has already been fixed.', 'An entry is fixed only once');
select pg_temp.act_as('00000000-0000-0000-0000-00000000000c');
create temp table uche_out on commit drop as select pg_temp.scan('UAAAAAAAAAAAAAAAAAAAAAAA') r;
select is((select r->>'state' from uche_out), 'checked_out',
  'After the wrong check-out is cancelled, the next scan is a check-out again');
select is((select r->>'cleared_reason' from uche_out), 'Dentist at 2 pm', 'The gate shows the early dismissal at check-out');

-- ---------- Records can't be changed; who sees what ----------
reset role;
select throws_ok($$update public.attendance_event set kind = 'out'$$, '42501', null, 'Gate records are never changed');
select throws_ok($$delete from public.attendance_event$$, '42501', null, 'Gate records are never deleted');

select pg_temp.act_as('00000000-0000-0000-0000-00000000000c');
select is((select count(*)::int from public.attendance_event), 0, 'A gate officer can''t read gate records directly');
select pg_temp.act_as('00000000-0000-0000-0000-00000000000b');
select throws_ok($$select pg_temp.scan('TAAAAAAAAAAAAAAAAAAAAAAA')$$, '42501', null, 'A teacher can''t scan (PRD section 4)');
select is((select array_agg(distinct s.full_name) from public.attendance_event e join public.student s on s.id = e.student_id),
  array['Tolu Bello'], 'A teacher sees gate records for their own class only');
select pg_temp.act_as('00000000-0000-0000-0000-00000000000d');
select is((select count(*)::int from public.attendance_event where student_id <> '00000000-0000-0000-0000-0000000d0021'), 0,
  'A parent sees only their own child''s gate records');
select pg_temp.act_as('00000000-0000-0000-0000-00000000000f');
select throws_ok($$select * from public.gate_today()$$, '42501', null, 'A student can''t open the admin''s today list');
select pg_temp.act_as('00000000-0000-0000-0000-00000000000e');
select is((select count(*)::int from public.gate_recent()), 0, 'Another school''s gate officer sees none of this school''s scans');

-- ---------- The audit log ----------
reset role;
select is((select array_agg(action order by action) from public.audit_log
            where school_id = '00000000-0000-0000-0000-0000000000aa'
              and action in ('gate_manual', 'gate_reentry', 'gate_corrected', 'early_dismissal', 'day_pass_issued', 'school_times_changed')),
  array['day_pass_issued', 'early_dismissal', 'gate_corrected', 'gate_manual', 'gate_reentry', 'school_times_changed'],
  'Manual entries, re-entries, corrections, early dismissals, day passes and time changes are all in the audit log');

select * from finish();
rollback;
