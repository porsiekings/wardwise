-- Stage 10c-4: push alerts for parents. A parent turns alerts on for their own phones only;
-- nobody else sees those phones; messages go by push to parents who allowed it, with an SMS
-- at once when no phone accepts it; phones that are gone are removed; every change is logged.
begin;

create extension if not exists pgtap with schema extensions;

select plan(27);

insert into platform.schools (id, name, short_name, subdomain, brand_color, tint_color) values
  ('00000000-0000-0000-0000-0000000000aa', 'Push School A', 'Push A', 'push-a', '#065F46', '#ECFDF5'),
  ('00000000-0000-0000-0000-0000000000bb', 'Push School B', 'Push B', 'push-b', '#0A3D8F', '#EAF1FC');
insert into auth.users (id, email, aud, role, created_at) values
  ('00000000-0000-0000-0000-00000000000a', 'admin-a@push.test', 'authenticated', 'authenticated', now()),
  ('00000000-0000-0000-0000-00000000000c', 'teacher-a@push.test', 'authenticated', 'authenticated', now()),
  ('00000000-0000-0000-0000-00000000000d', 'parent1-a@push.test', 'authenticated', 'authenticated', now()),
  ('00000000-0000-0000-0000-00000000000e', 'parent2-a@push.test', 'authenticated', 'authenticated', now()),
  ('00000000-0000-0000-0000-00000000000f', 'parent-b@push.test', 'authenticated', 'authenticated', now());
insert into public.guardian (id, school_id, full_name, phone, consent_on, consent_method) values
  ('00000000-0000-0000-0000-0000000e0031', '00000000-0000-0000-0000-0000000000aa', 'Funke Bello', '+2348000000301', current_date, 'paper form'),
  ('00000000-0000-0000-0000-0000000e0032', '00000000-0000-0000-0000-0000000000aa', 'Nkem Okoro', '+2348000000302', current_date, 'paper form'),
  ('00000000-0000-0000-0000-0000000e0033', '00000000-0000-0000-0000-0000000000bb', 'Bola Bee', '+2348000000303', current_date, 'paper form');
insert into public.student (id, school_id, admission_no, full_name) values
  ('00000000-0000-0000-0000-0000000e0021', '00000000-0000-0000-0000-0000000000aa', 'PA/001', 'Tolu Bello'),
  ('00000000-0000-0000-0000-0000000e0022', '00000000-0000-0000-0000-0000000000aa', 'PA/002', 'Femi Okoro');
insert into public.student_guardian (school_id, student_id, guardian_id, relationship, is_primary) values
  ('00000000-0000-0000-0000-0000000000aa', '00000000-0000-0000-0000-0000000e0021', '00000000-0000-0000-0000-0000000e0031', 'mother', true),
  ('00000000-0000-0000-0000-0000000000aa', '00000000-0000-0000-0000-0000000e0022', '00000000-0000-0000-0000-0000000e0032', 'mother', true);
insert into public.school_member (school_id, user_id, full_name, email, role, guardian_id, must_change_password) values
  ('00000000-0000-0000-0000-0000000000aa', '00000000-0000-0000-0000-00000000000a', 'Ada Admin', 'admin-a@push.test', 'school_admin', null, false),
  ('00000000-0000-0000-0000-0000000000aa', '00000000-0000-0000-0000-00000000000c', 'Tobi Teacher', 'teacher-a@push.test', 'teacher', null, false),
  ('00000000-0000-0000-0000-0000000000aa', '00000000-0000-0000-0000-00000000000d', 'Funke Bello', 'parent1-a@push.test', 'parent', '00000000-0000-0000-0000-0000000e0031', false),
  ('00000000-0000-0000-0000-0000000000aa', '00000000-0000-0000-0000-00000000000e', 'Nkem Okoro', 'parent2-a@push.test', 'parent', '00000000-0000-0000-0000-0000000e0032', false),
  ('00000000-0000-0000-0000-0000000000bb', '00000000-0000-0000-0000-00000000000f', 'Bola Bee', 'parent-b@push.test', 'parent', '00000000-0000-0000-0000-0000000e0033', false);

-- Other schools' waiting messages (the laptop's sample data) wait until after this test.
update public.message set next_attempt_at = now() + interval '1 day'
  where school_id <> '00000000-0000-0000-0000-0000000000aa' and status in ('queued', 'sending');

create function pg_temp.act_as(p_user uuid) returns void language plpgsql as $$
begin
  execute 'reset role';
  perform set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated', 'aal', 'aal2')::text, true);
  execute 'set local role authenticated';
end $$;
grant execute on function pg_temp.act_as(uuid) to authenticated;

-- A phone's push address and keys, as a browser gives them (pretend ones).
create function pg_temp.add(p_n text) returns void language sql as $$
  select public.push_device_add('https://push.practice.test/' || p_n, repeat('B', 87), repeat('a', 22), 'Android phone')
$$;
grant execute on function pg_temp.add(text) to authenticated;

-- ---------- Who may turn alerts on ----------
select pg_temp.act_as('00000000-0000-0000-0000-00000000000c');
select throws_ok($$select pg_temp.add('teacher')$$, '42501', null, 'Staff can''t turn on parent alerts');

select pg_temp.act_as('00000000-0000-0000-0000-00000000000d');
select lives_ok($$select pg_temp.add('one')$$, 'A parent turns on alerts for their phone');
select lives_ok($$select pg_temp.add('one')$$, 'Doing it again on the same phone is fine');
select is((select count(*)::int from public.push_device), 1, 'And it is still one phone');
select throws_ok($$select public.push_device_add('http://insecure.test/x', repeat('B', 87), repeat('a', 22), 'Phone')$$,
  '23514', null, 'A push address that isn''t secure is refused');
select throws_ok($$insert into public.push_device (school_id, user_id, guardian_id, endpoint, p256dh, auth, label)
  values ('00000000-0000-0000-0000-0000000000aa', '00000000-0000-0000-0000-00000000000d', '00000000-0000-0000-0000-0000000e0031',
          'https://push.practice.test/direct', repeat('B', 87), repeat('a', 22), 'Phone')$$,
  '42501', null, 'Phones can only be added through the alerts button');
select throws_ok($$select * from public.push_targets(gen_random_uuid())$$, '42501', null,
  'Only the server''s sender can read where alerts go');

select pg_temp.act_as('00000000-0000-0000-0000-00000000000e');
select is((select count(*)::int from public.push_device), 0, 'Another parent at the school sees none of these phones');
select lives_ok($$select public.push_device_remove('https://push.practice.test/one')$$, 'Another parent trying to turn them off ...');
select pg_temp.act_as('00000000-0000-0000-0000-00000000000a');
select is((select count(*)::int from public.push_device), 0, 'Nor does the school admin');
select pg_temp.act_as('00000000-0000-0000-0000-00000000000f');
select is((select count(*)::int from public.push_device), 0, 'Nor another school');
reset role;
select is((select count(*)::int from public.push_device), 1, '... changes nothing');

-- ---------- Messages go by push to parents who allowed it ----------
select platform.queue_for_student('00000000-0000-0000-0000-0000000000aa', '00000000-0000-0000-0000-0000000e0021', 'check_in', null, now());
select platform.queue_for_student('00000000-0000-0000-0000-0000000000aa', '00000000-0000-0000-0000-0000000e0022', 'check_in', null, now());
select is((select channel from public.message where guardian_id = '00000000-0000-0000-0000-0000000e0031'), 'push',
  'A parent who turned on alerts gets a push');
select is((select channel from public.message where guardian_id = '00000000-0000-0000-0000-0000000e0032'), 'whatsapp',
  'A parent who didn''t keeps WhatsApp, as before');
select is((select array_agg(endpoint) from public.push_targets((select id from public.message where school_id = '00000000-0000-0000-0000-0000000000aa' and channel = 'push'))),
  array['https://push.practice.test/one'], 'The sender finds the parent''s phone');

-- No phone accepted it: no more tries, an SMS at once.
create temp table claimed on commit drop as select * from public.messages_claim(50);
select public.message_result(c.id, false, null, 'No phone accepted the alert.', 60) from claimed c where c.channel = 'push';
select is((select status || ':' || attempts from public.message where school_id = '00000000-0000-0000-0000-0000000000aa' and channel = 'push'), 'failed:1',
  'A push no phone accepted isn''t tried again');
select is((select count(*)::int from public.message m where m.channel = 'sms'
            and m.fallback_of = (select id from public.message where school_id = '00000000-0000-0000-0000-0000000000aa' and channel = 'push')), 1,
  'An SMS goes in its place at once');
select pg_temp.act_as('00000000-0000-0000-0000-00000000000a');
select is((select fallback_channel from public.messages_find('', '', 50) where channel = 'sms'), 'push',
  'The message log says the SMS stood in for a push');
select is((select used from public.message_budget_status()), 2, 'Pushes don''t count against the monthly limit');
reset role;

-- A phone that is gone for good is removed; the next message goes by WhatsApp again.
select public.push_device_used('https://push.practice.test/one', true);
select is((select count(*)::int from public.push_device), 0, 'A phone that is gone is removed');
select platform.queue_for_student('00000000-0000-0000-0000-0000000000aa', '00000000-0000-0000-0000-0000000e0021', 'check_out', null, now());
select is((select channel from public.message where guardian_id = '00000000-0000-0000-0000-0000000e0031' and kind = 'check_out'),
  'whatsapp', 'Then that parent gets WhatsApp again');

-- ---------- Test alerts ----------
select pg_temp.act_as('00000000-0000-0000-0000-00000000000d');
select throws_ok($$select public.push_test()$$, '23514', null, 'A test alert needs alerts turned on first');
select pg_temp.add('two');
select public.push_test();
reset role;
select public.message_result(c.id, false, null, 'No phone accepted the alert.', 60) from public.messages_claim(50) c
  where c.body like '%test alert%';
select is((select count(*)::int from public.message where school_id = '00000000-0000-0000-0000-0000000000aa' and kind = 'test_alert' and channel = 'push' and status = 'failed'), 1,
  'A test alert goes by push to the parent''s phone');
select is((select count(*)::int from public.message where school_id = '00000000-0000-0000-0000-0000000000aa' and kind = 'test_alert' and channel = 'sms'), 0,
  'And a failed test alert sends no SMS');

-- ---------- At most 5 phones, turning off, and the log ----------
select pg_temp.act_as('00000000-0000-0000-0000-00000000000d');
select pg_temp.add(n::text) from generate_series(3, 7) n;
select is((select count(*)::int from public.push_device), 5, 'A parent keeps at most 5 phones (the oldest goes)');
select public.push_device_remove('https://push.practice.test/7');
select is((select count(*)::int from public.push_device), 4, 'A parent turns alerts off for a phone');
reset role;
select is(
  (select array_agg(action order by id) from public.audit_log
    where school_id = '00000000-0000-0000-0000-0000000000aa' and action like 'push_device%' and target_name = 'Funke Bello'),
  array['push_device_added', 'push_device_added', 'push_device_added', 'push_device_added', 'push_device_added',
        'push_device_added', 'push_device_added', 'push_device_removed'],
  'Turning alerts on (once per phone) and off is logged');

select * from finish();
rollback;
