-- Stage 7: parent messages (sandbox only). Friday closing, queueing on every scan, consent and
-- parents' choices, retries and the SMS fallback, absence alerts once a day, wording, budget,
-- SMS password codes, and who may see what.
begin;

create extension if not exists pgtap with schema extensions;

select plan(40);

insert into platform.schools (id, name, short_name, subdomain, brand_color, tint_color, start_time, late_after, close_time, close_time_friday) values
  ('00000000-0000-0000-0000-0000000000aa', 'Message School A', 'Msg A', 'msg-a', '#065F46', '#ECFDF5', '00:00', '00:01', '16:00', '13:00'),
  ('00000000-0000-0000-0000-0000000000bb', 'Message School B', 'Msg B', 'msg-b', '#0A3D8F', '#EAF1FC', '00:00', '00:01', '23:59', null);

insert into auth.users (id, email, aud, role, created_at) values
  ('00000000-0000-0000-0000-00000000000a', 'admin-a@msg.test', 'authenticated', 'authenticated', now()),
  ('00000000-0000-0000-0000-00000000000b', 'teacher-a@msg.test', 'authenticated', 'authenticated', now()),
  ('00000000-0000-0000-0000-00000000000c', 'gate-a@msg.test', 'authenticated', 'authenticated', now()),
  ('00000000-0000-0000-0000-00000000000d', 'parent-a@msg.test', 'authenticated', 'authenticated', now()),
  ('00000000-0000-0000-0000-00000000000e', 'admin-b@msg.test', 'authenticated', 'authenticated', now());

insert into public.school_member (school_id, user_id, full_name, email, phone, role, must_change_password) values
  ('00000000-0000-0000-0000-0000000000aa', '00000000-0000-0000-0000-00000000000a', 'Ada Admin', 'admin-a@msg.test', null, 'school_admin', false),
  ('00000000-0000-0000-0000-0000000000aa', '00000000-0000-0000-0000-00000000000b', 'Tobi Teacher', 'teacher-a@msg.test', null, 'teacher', false),
  ('00000000-0000-0000-0000-0000000000aa', '00000000-0000-0000-0000-00000000000c', 'Gbenga Gate', null, '+2348000000500', 'gate_officer', false),
  ('00000000-0000-0000-0000-0000000000bb', '00000000-0000-0000-0000-00000000000e', 'Bola Admin', 'admin-b@msg.test', null, 'school_admin', false);

insert into public.academic_year (id, school_id, name, starts_on, ends_on, is_current) values
  ('00000000-0000-0000-0000-0000000e0001', '00000000-0000-0000-0000-0000000000aa', '2026/2027', '2026-09-07', '2027-07-23', true);
insert into public.class (id, school_id, academic_year_id, level, arm, class_teacher_id) values
  ('00000000-0000-0000-0000-0000000e0011', '00000000-0000-0000-0000-0000000000aa', '00000000-0000-0000-0000-0000000e0001', 'jss1', 'A', '00000000-0000-0000-0000-00000000000b');
-- Tolu: parent with consent. Femi: parent without consent. Kemi: parent who turned arrivals off.
-- Bayo: parent whose WhatsApp always fails (practice number ending 99). Sade: parent with consent.
insert into public.student (id, school_id, admission_no, full_name, class_id) values
  ('00000000-0000-0000-0000-0000000e0021', '00000000-0000-0000-0000-0000000000aa', 'MA/001', 'Tolu Bello', '00000000-0000-0000-0000-0000000e0011'),
  ('00000000-0000-0000-0000-0000000e0022', '00000000-0000-0000-0000-0000000000aa', 'MA/002', 'Femi Okoro', '00000000-0000-0000-0000-0000000e0011'),
  ('00000000-0000-0000-0000-0000000e0023', '00000000-0000-0000-0000-0000000000aa', 'MA/003', 'Kemi Ade', '00000000-0000-0000-0000-0000000e0011'),
  ('00000000-0000-0000-0000-0000000e0024', '00000000-0000-0000-0000-0000000000aa', 'MA/004', 'Bayo Ade', '00000000-0000-0000-0000-0000000e0011'),
  ('00000000-0000-0000-0000-0000000e0025', '00000000-0000-0000-0000-0000000000aa', 'MA/005', 'Sade Obi', '00000000-0000-0000-0000-0000000e0011');
insert into public.guardian (id, school_id, full_name, phone, consent_on, consent_method, notify_arrivals) values
  ('00000000-0000-0000-0000-0000000e0031', '00000000-0000-0000-0000-0000000000aa', 'Funke Bello', '+2348000000301', current_date, 'paper form', true),
  ('00000000-0000-0000-0000-0000000e0032', '00000000-0000-0000-0000-0000000000aa', 'Nkem Okoro', '+2348000000302', null, null, true),
  ('00000000-0000-0000-0000-0000000e0033', '00000000-0000-0000-0000-0000000000aa', 'Yemi Ade', '+2348000000303', current_date, 'paper form', false),
  ('00000000-0000-0000-0000-0000000e0034', '00000000-0000-0000-0000-0000000000aa', 'Wale Ade', '+2348000000399', current_date, 'paper form', true),
  ('00000000-0000-0000-0000-0000000e0035', '00000000-0000-0000-0000-0000000000aa', 'Bimpe Obi', '+2348000000305', current_date, 'paper form', true);
insert into public.student_guardian (school_id, student_id, guardian_id, relationship, is_primary) values
  ('00000000-0000-0000-0000-0000000000aa', '00000000-0000-0000-0000-0000000e0021', '00000000-0000-0000-0000-0000000e0031', 'mother', true),
  ('00000000-0000-0000-0000-0000000000aa', '00000000-0000-0000-0000-0000000e0022', '00000000-0000-0000-0000-0000000e0032', 'mother', true),
  ('00000000-0000-0000-0000-0000000000aa', '00000000-0000-0000-0000-0000000e0023', '00000000-0000-0000-0000-0000000e0033', 'mother', true),
  ('00000000-0000-0000-0000-0000000000aa', '00000000-0000-0000-0000-0000000e0024', '00000000-0000-0000-0000-0000000e0034', 'father', true),
  ('00000000-0000-0000-0000-0000000000aa', '00000000-0000-0000-0000-0000000e0025', '00000000-0000-0000-0000-0000000e0035', 'mother', true);
insert into public.school_member (school_id, user_id, full_name, phone, role, guardian_id, must_change_password) values
  ('00000000-0000-0000-0000-0000000000aa', '00000000-0000-0000-0000-00000000000d', 'Funke Bello', '+2348000000301', 'parent', '00000000-0000-0000-0000-0000000e0031', false);

-- This test is about messages, not the calendar (Stage 8): every day counts as a school day here,
-- so it passes on weekends and holidays too. Rolled back with everything else.
create or replace function platform.is_school_day(p_school_id uuid, p_day date) returns boolean
language sql stable set search_path = '' as $f$ select true $f$;

create function pg_temp.act_as(p_user uuid) returns void language plpgsql as $$
begin
  execute 'reset role';
  perform set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated', 'aal', 'aal2')::text, true);
  execute 'set local role authenticated';
end $$;
grant execute on function pg_temp.act_as(uuid) to authenticated;

create function pg_temp.msg(p_student uuid) returns public.message language sql as $$
  select * from public.message where student_id = p_student order by created_at desc, channel desc limit 1
$$;

-- ---------- Friday closing (owner, 5 November 2026) ----------
select is(platform.closing_time((select s from platform.schools s where id = '00000000-0000-0000-0000-0000000000aa'), '2026-11-06 12:00'),
  '13:00'::time, 'On a Friday the school''s Friday closing time applies');
select is(platform.closing_time((select s from platform.schools s where id = '00000000-0000-0000-0000-0000000000aa'), '2026-11-05 12:00'),
  '16:00'::time, 'On other days the usual closing time applies');
select is(platform.closing_time((select s from platform.schools s where id = '00000000-0000-0000-0000-0000000000bb'), '2026-11-06 12:00'),
  '23:59'::time, 'A school with no Friday time closes at the usual time on Fridays');

-- ---------- Every scan queues its messages (FR-6.1) ----------
select pg_temp.act_as('00000000-0000-0000-0000-00000000000c');
select is(public.gate_manual('00000000-0000-0000-0000-0000000e0021', 'forgot_card', null, 'Main gate')->>'state', 'checked_in',
  'Tolu is checked in');
reset role;
select is((pg_temp.msg('00000000-0000-0000-0000-0000000e0021')).status, 'queued', 'A message to Tolu''s parent is queued in the same step');
select is((pg_temp.msg('00000000-0000-0000-0000-0000000e0021')).channel, 'whatsapp', 'WhatsApp is tried first (FR-6.5)');
select ok((pg_temp.msg('00000000-0000-0000-0000-0000000e0021')).body ~ '^Msg A: Tolu arrived late at \d{1,2}:\d{2} [ap]m\.$',
  'The message gives the school, the first name, the time and "late" (FR-6.2)');

select pg_temp.act_as('00000000-0000-0000-0000-00000000000c');
select public.gate_manual('00000000-0000-0000-0000-0000000e0022', 'forgot_card', null, 'Main gate');
select public.gate_manual('00000000-0000-0000-0000-0000000e0023', 'forgot_card', null, 'Main gate');
reset role;
select is((pg_temp.msg('00000000-0000-0000-0000-0000000e0022')).not_sent_reason, 'no_consent',
  'A parent with no consent recorded gets no message, and the log says why (NDPA)');
select is((pg_temp.msg('00000000-0000-0000-0000-0000000e0023')).not_sent_reason, 'parent_choice',
  'A parent who turned arrival messages off gets none (FR-6.6)');

-- ---------- The sender: sent, delivered, retries and the SMS fallback (FR-6.4) ----------
-- The sender serves every school; messages already waiting in this database (from earlier
-- runs) are put off for this test only (everything here is rolled back).
update public.message set next_attempt_at = now() + interval '1 day'
 where school_id <> '00000000-0000-0000-0000-0000000000aa' and status in ('queued', 'sending');
set local role service_role;
create temp table claimed on commit drop as select * from public.messages_claim(50);
select is((select count(*)::int from claimed), 1, 'The sender takes only messages waiting to go');
select public.message_result((select id from claimed), true, 'practice-1', null);
select public.message_delivered((select id from claimed));
reset role;
select is((pg_temp.msg('00000000-0000-0000-0000-0000000e0021')).status, 'delivered', 'A sent message is tracked to delivered');

select pg_temp.act_as('00000000-0000-0000-0000-00000000000c');
select public.gate_manual('00000000-0000-0000-0000-0000000e0024', 'forgot_card', null, 'Main gate');
set local role service_role;
create temp table try1 on commit drop as select * from public.messages_claim(50);
select public.message_result((select id from try1), false, null, 'Practice WhatsApp failure', 60);
reset role;
select ok((pg_temp.msg('00000000-0000-0000-0000-0000000e0024')).status = 'queued'
          and (pg_temp.msg('00000000-0000-0000-0000-0000000e0024')).next_attempt_at > now(),
  'A failed message waits and is tried again later');
set local role service_role;
select is((select count(*)::int from public.messages_claim(50)), 0, 'It isn''t tried again before its time');
update public.message set next_attempt_at = now() where id = (select id from try1);
select public.message_result((select id from public.messages_claim(50) limit 1), false, null, 'Practice WhatsApp failure', 0);
select public.message_result((select id from public.messages_claim(50) limit 1), false, null, 'Practice WhatsApp failure', 0);
reset role;
select is((select status from public.message where id = (select id from try1)), 'failed', 'After 3 tries the WhatsApp message is marked failed');
select is((select channel || ' ' || status from public.message where fallback_of = (select id from try1)), 'sms queued',
  'An SMS with the same words is queued in its place');

-- ---------- Absence alerts (FR-6.3) ----------
-- Sade's mother turned arrival and departure messages off; absence alerts still go (safety).
update public.guardian set notify_arrivals = false, notify_departures = false where id = '00000000-0000-0000-0000-0000000e0035';
select pg_temp.act_as('00000000-0000-0000-0000-00000000000a');
select is(public.absence_alerts_due(), 1, 'Only Sade, who has no gate entry today, is due an absence alert');
select is(public.absence_alerts_send(), 1, 'An admin sends the absence alerts');
select is(public.absence_alerts_send(), 0, 'Sending again sends nothing: one alert per student per day');
reset role;
select is((pg_temp.msg('00000000-0000-0000-0000-0000000e0025')).body,
  'Msg A: Sade has not arrived at school today. Please contact the school.', 'The absence alert names the child');
select is((pg_temp.msg('00000000-0000-0000-0000-0000000e0025')).status, 'queued',
  'Absence alerts are queued even for parents who turned other messages off (safety)');

-- An absence alert whose WhatsApp fails 3 times gets its SMS too (it's the same alert).
reset role;
update public.guardian set phone = '+2348000000398' where id = '00000000-0000-0000-0000-0000000e0035';
update public.message set to_phone = '+2348000000398', next_attempt_at = now() - interval '1 second'
 where student_id = '00000000-0000-0000-0000-0000000e0025' and kind = 'absence';
update public.message set next_attempt_at = now() + interval '1 day'
 where status = 'queued' and not (student_id = '00000000-0000-0000-0000-0000000e0025' and kind = 'absence');
set local role service_role;
select public.message_result(c.id, false, null, 'Practice WhatsApp failure', 0) from public.messages_claim(5) c;
select public.message_result(c.id, false, null, 'Practice WhatsApp failure', 0) from public.messages_claim(5) c;
select public.message_result(c.id, false, null, 'Practice WhatsApp failure', 0) from public.messages_claim(5) c;
reset role;
select is((select string_agg(channel || ' ' || status, ', ' order by channel desc) from public.message
            where student_id = '00000000-0000-0000-0000-0000000e0025' and kind = 'absence'),
  'whatsapp failed, sms queued', 'A failed absence alert gets its SMS fallback, and nothing is left stuck "sending"');

-- ---------- Wording (FR-6.7) ----------
select pg_temp.act_as('00000000-0000-0000-0000-00000000000a');
select throws_ok($$select public.message_template_set('check_out', 'Your child has gone home.')$$, '23514',
  'Keep {first_name} in the message, so parents know which child it is about.', 'Wording must name the child');
select lives_ok($$select public.message_template_set('check_out', '{school}: {first_name} is on the way home ({time}).')$$,
  'An admin writes the school''s own wording');
select is((select is_default from public.message_templates() where kind = 'check_out'), false, 'The school''s wording is used from now on');
select lives_ok($$select public.message_template_set('check_out', null)$$, 'Clearing it goes back to Wardwise''s wording');
select is((select body from public.message_templates() where kind = 'check_out'), '{school}: {first_name} left school at {time}.',
  'Wardwise''s wording is back');

-- ---------- Budget (FR-6.9) ----------
select lives_ok($$select public.message_budget_set(6)$$, 'An admin sets a monthly limit');
select is((select level from public.message_budget_status()), 'near', 'The budget warns at 80%: messages not sent don''t count');
select lives_ok($$select public.message_budget_set(3)$$, 'A lower limit');
select is((select level from public.message_budget_status()), 'reached', 'The budget says when the limit is reached');

-- ---------- Password reset by SMS code ----------
set local role service_role;
select lives_ok($$select public.phone_reset_request('msg-a', '0800 000 0500')$$, 'A code is requested for a phone number');
select lives_ok($$select public.phone_reset_request('msg-a', '0800 000 0599')$$, 'A number with no account gets the same quiet answer');
select is(public.phone_reset_verify('msg-a', '0800 000 0500', '000000'), null::uuid, 'A wrong code doesn''t work');
select is(public.phone_reset_verify('msg-a', '0800 000 0500',
  (select substring(body from '\d{6}') from public.message where kind = 'password_code' order by created_at desc limit 1)),
  '00000000-0000-0000-0000-00000000000c'::uuid, 'The right code identifies the account');
select is(public.phone_reset_verify('msg-a', '0800 000 0500',
  (select substring(body from '\d{6}') from public.message where kind = 'password_code' order by created_at desc limit 1)),
  null::uuid, 'A code works only once');
reset role;
select is((select count(*)::int from public.password_reset_code where code_hash ~ '^\d{6}$'), 0, 'Codes are kept only as hashes');

-- ---------- Who sees what ----------
select pg_temp.act_as('00000000-0000-0000-0000-00000000000d');
select is((select count(*)::int from public.message where guardian_id <> '00000000-0000-0000-0000-0000000e0031'), 0,
  'A parent sees only their own messages');
select pg_temp.act_as('00000000-0000-0000-0000-00000000000a');
select is((select count(*)::int from public.message where kind = 'password_code'), 0, 'Admins never see password codes');
select pg_temp.act_as('00000000-0000-0000-0000-00000000000b');
select is((select count(*)::int from public.message), 0, 'A teacher sees no parent messages');
select throws_ok($$select * from public.messages_claim(5)$$, '42501', null, 'Only the server''s sender can take messages from the queue');

select * from finish();
rollback;
