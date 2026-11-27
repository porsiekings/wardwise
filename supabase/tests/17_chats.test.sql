-- Step 7: chats between parents and the school. A parent writes to their child's teachers and the
-- office only; a teacher to their pupils' families only; only the two sides read a chat; the school
-- may open any chat, logged; staff replies give the family a push alert, never an SMS.
begin;

create extension if not exists pgtap with schema extensions;

select plan(26);

insert into platform.schools (id, name, short_name, subdomain, brand_color, tint_color) values
  ('00000000-0000-0000-0000-0000000000aa', 'Chat School A', 'Chat A', 'chat-a', '#065F46', '#ECFDF5'),
  ('00000000-0000-0000-0000-0000000000bb', 'Chat School B', 'Chat B', 'chat-b', '#0A3D8F', '#EAF1FC');
insert into auth.users (id, email, aud, role, created_at) values
  ('00000000-0000-0000-0000-000000000001', 'owner-a@chat.test', 'authenticated', 'authenticated', now()),
  ('00000000-0000-0000-0000-00000000000a', 'admin-a@chat.test', 'authenticated', 'authenticated', now()),
  ('00000000-0000-0000-0000-00000000000c', 'maths-a@chat.test', 'authenticated', 'authenticated', now()),
  ('00000000-0000-0000-0000-00000000000d', 'other-a@chat.test', 'authenticated', 'authenticated', now()),
  ('00000000-0000-0000-0000-00000000000e', 'parent1-a@chat.test', 'authenticated', 'authenticated', now()),
  ('00000000-0000-0000-0000-00000000000f', 'parent2-a@chat.test', 'authenticated', 'authenticated', now()),
  ('00000000-0000-0000-0000-0000000000b1', 'admin-b@chat.test', 'authenticated', 'authenticated', now());
insert into public.guardian (id, school_id, full_name, phone, consent_on, consent_method) values
  ('00000000-0000-0000-0000-0000000e0031', '00000000-0000-0000-0000-0000000000aa', 'Funke Bello', '+2348000000301', current_date, 'paper form'),
  ('00000000-0000-0000-0000-0000000e0032', '00000000-0000-0000-0000-0000000000aa', 'Nkem Okoro', '+2348000000302', current_date, 'paper form');
insert into public.school_member (school_id, user_id, full_name, email, role, guardian_id, must_change_password) values
  ('00000000-0000-0000-0000-0000000000aa', '00000000-0000-0000-0000-000000000001', 'Ola Owner', 'owner-a@chat.test', 'proprietor', null, false),
  ('00000000-0000-0000-0000-0000000000aa', '00000000-0000-0000-0000-00000000000a', 'Ada Admin', 'admin-a@chat.test', 'school_admin', null, false),
  ('00000000-0000-0000-0000-0000000000aa', '00000000-0000-0000-0000-00000000000c', 'Tobi Maths', 'maths-a@chat.test', 'teacher', null, false),
  ('00000000-0000-0000-0000-0000000000aa', '00000000-0000-0000-0000-00000000000d', 'Uche Other', 'other-a@chat.test', 'teacher', null, false),
  ('00000000-0000-0000-0000-0000000000aa', '00000000-0000-0000-0000-00000000000e', 'Funke Bello', 'parent1-a@chat.test', 'parent', '00000000-0000-0000-0000-0000000e0031', false),
  ('00000000-0000-0000-0000-0000000000aa', '00000000-0000-0000-0000-00000000000f', 'Nkem Okoro', 'parent2-a@chat.test', 'parent', '00000000-0000-0000-0000-0000000e0032', false),
  ('00000000-0000-0000-0000-0000000000bb', '00000000-0000-0000-0000-0000000000b1', 'Bayo Admin', 'admin-b@chat.test', 'school_admin', null, false);
insert into public.academic_year (id, school_id, name, starts_on, ends_on, is_current) values
  ('00000000-0000-0000-0000-00000000a001', '00000000-0000-0000-0000-0000000000aa', '2026/2027', '2026-09-07', '2027-07-23', true);
insert into public.class (id, school_id, academic_year_id, level, arm) values
  ('00000000-0000-0000-0000-00000000a021', '00000000-0000-0000-0000-0000000000aa', '00000000-0000-0000-0000-00000000a001', 'jss1', 'A'),
  ('00000000-0000-0000-0000-00000000a022', '00000000-0000-0000-0000-0000000000aa', '00000000-0000-0000-0000-00000000a001', 'jss2', 'A');
insert into public.student (id, school_id, admission_no, full_name, class_id) values
  ('00000000-0000-0000-0000-0000000e0021', '00000000-0000-0000-0000-0000000000aa', 'CA/001', 'Tolu Bello', '00000000-0000-0000-0000-00000000a021'),
  ('00000000-0000-0000-0000-0000000e0022', '00000000-0000-0000-0000-0000000000aa', 'CA/002', 'Femi Okoro', '00000000-0000-0000-0000-00000000a022');
insert into public.student_guardian (school_id, student_id, guardian_id, relationship, is_primary) values
  ('00000000-0000-0000-0000-0000000000aa', '00000000-0000-0000-0000-0000000e0021', '00000000-0000-0000-0000-0000000e0031', 'mother', true),
  ('00000000-0000-0000-0000-0000000000aa', '00000000-0000-0000-0000-0000000e0022', '00000000-0000-0000-0000-0000000e0032', 'mother', true);
insert into public.subject (id, school_id, name) values
  ('00000000-0000-0000-0000-00000000a031', '00000000-0000-0000-0000-0000000000aa', 'Mathematics');
-- Tobi teaches Mathematics in JSS 1A (Tolu's class). Uche leads JSS 2A (Femi's class).
insert into public.teaching (school_id, teacher_id, subject_id, class_id) values
  ('00000000-0000-0000-0000-0000000000aa', '00000000-0000-0000-0000-00000000000c', '00000000-0000-0000-0000-00000000a031', '00000000-0000-0000-0000-00000000a021');
update public.class set class_teacher_id = '00000000-0000-0000-0000-00000000000d' where id = '00000000-0000-0000-0000-00000000a022';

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

create function pg_temp.count_of(p_sql text) returns bigint language plpgsql security definer as $$
declare n bigint;
begin execute p_sql into n; return n; end $$;
grant execute on function pg_temp.count_of(text) to authenticated;

-- ---------- Who a parent may write to ----------
select pg_temp.act_as('00000000-0000-0000-0000-00000000000e');
select is((select reason from public.chat_contacts() where id = '00000000-0000-0000-0000-00000000000c'),
  'Mathematics, Tolu (JSS 1A)', 'A parent sees their child''s Mathematics teacher, with why');
select is((select count(*) from public.chat_contacts() where is_office), 2::bigint, 'and the proprietor and the school office');
select is((select count(*) from public.chat_contacts() where id = '00000000-0000-0000-0000-00000000000d'), 0::bigint,
  'but not a teacher who doesn''t teach their child');
select throws_ok($$select public.chat_start('00000000-0000-0000-0000-00000000000d')$$, '42501', null,
  'Starting a chat with that teacher is refused');
select lives_ok($$select public.chat_start('00000000-0000-0000-0000-00000000000c')$$, 'A parent starts a chat with the Maths teacher');
select is(public.chat_start('00000000-0000-0000-0000-00000000000c'),
  (select id from public.chat where staff_id = '00000000-0000-0000-0000-00000000000c'), 'Starting again opens the same chat');
select lives_ok($$select public.chat_send((select id from public.chat limit 1), '  Good morning, how is Tolu doing?  ')$$,
  'The parent sends a message');
select throws_ok($$select public.chat_send((select id from public.chat limit 1), '   ')$$, '23514', null, 'An empty message is refused');
select is(pg_temp.count_of($$select count(*) from public.message where school_id = '00000000-0000-0000-0000-0000000000aa' and kind = 'chat_reply'$$),
  0::bigint, 'A parent''s own message alerts nobody by phone');

-- ---------- Who a teacher may write to ----------
select pg_temp.act_as('00000000-0000-0000-0000-00000000000c');
select is((select reason from public.chat_contacts()), 'mother of Tolu, JSS 1A', 'The Maths teacher sees Tolu''s mother');
select throws_ok($$select public.chat_start('00000000-0000-0000-0000-0000000e0032')$$, '42501', null,
  'but can''t write to a family they don''t teach');
select is((select unread from public.chat_list()), 1, 'One new message for the teacher');
select is(public.chat_unread_count(), 1, 'and the menu shows 1');
select lives_ok($$select public.chat_mark_read((select id from public.chat limit 1))$$, 'The teacher reads it');
select is(public.chat_unread_count(), 0, 'Nothing new now');

-- The family has a phone with alerts on: a reply gives one push, never an SMS.
reset role;
insert into public.push_device (school_id, user_id, guardian_id, endpoint, p256dh, auth, label)
  values ('00000000-0000-0000-0000-0000000000aa', '00000000-0000-0000-0000-00000000000e', '00000000-0000-0000-0000-0000000e0031',
          'https://push.practice.test/chat', repeat('B', 87), repeat('a', 22), 'Android phone');
select pg_temp.act_as('00000000-0000-0000-0000-00000000000c');
select lives_ok($$select public.chat_send((select id from public.chat limit 1), 'Tolu is doing well in fractions.')$$, 'The teacher replies');
select is(pg_temp.count_of($$select count(*) from public.message where school_id = '00000000-0000-0000-0000-0000000000aa'
                               and kind = 'chat_reply' and channel = 'push'
                               and body = 'Chat A: New message from Tobi Maths. Open Wardwise to read it.'$$),
  1::bigint, 'The family gets one push saying who wrote, not what');

-- ---------- Only the two sides read it ----------
select pg_temp.act_as('00000000-0000-0000-0000-00000000000f');
select is((select count(*) from public.chat_message), 0::bigint, 'Another parent sees none of it');
select pg_temp.act_as('00000000-0000-0000-0000-00000000000d');
select is((select count(*) from public.chat), 0::bigint, 'Another teacher sees none of it');
select pg_temp.act_as('00000000-0000-0000-0000-0000000000b1');
select is((select count(*) from public.chat) + (select count(*) from public.chat_oversight_list()), 0::bigint, 'Another school sees none of it');

-- ---------- The school's view ----------
select pg_temp.act_as('00000000-0000-0000-0000-00000000000a');
select is((select count(*) from public.chat_message), 0::bigint, 'The admin can''t read chats directly');
select is((select messages from public.chat_oversight_list()), 2, 'but sees who talks to whom, without the words');
select is((select count(*) from public.chat_open_as_school((select id from public.chat_oversight_list() limit 1))), 2::bigint,
  'Opening it as the school shows the messages');
select is(pg_temp.count_of($$select count(*) from public.audit_log where school_id = '00000000-0000-0000-0000-0000000000aa' and action = 'chat_viewed'$$),
  1::bigint, 'and that opening is in the audit log');
select pg_temp.act_as('00000000-0000-0000-0000-00000000000c');
select throws_ok($$select * from public.chat_open_as_school((select id from public.chat limit 1))$$, '42501', null,
  'A teacher can''t use the school''s view');

-- ---------- Too many at once ----------
select pg_temp.act_as('00000000-0000-0000-0000-00000000000e');
select throws_ok($$select public.chat_send((select id from public.chat limit 1), 'again') from generate_series(1, 31)$$, '23514', null,
  'At most 30 messages in 10 minutes');

select * from finish();
rollback;
