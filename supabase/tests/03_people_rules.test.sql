-- Stage 2: who may manage whom, switching accounts off, one proprietor per school,
-- the audit log, sign-in checks, and the owner console's proprietor functions.
begin;

create extension if not exists pgtap with schema extensions;

select plan(29);

-- School A: proprietor P, school admin S, teacher T, gate officer G. School B: proprietor Q.
insert into platform.schools (id, name, short_name, subdomain, brand_color, tint_color) values
  ('00000000-0000-0000-0000-0000000000aa', 'Rules School A', 'Rules A', 'rules-a', '#065F46', '#ECFDF5'),
  ('00000000-0000-0000-0000-0000000000bb', 'Rules School B', 'Rules B', 'rules-b', '#0A3D8F', '#EAF1FC');

insert into auth.users (id, email, aud, role, created_at) values
  ('00000000-0000-0000-0000-00000000000a', 'p@rules.test', 'authenticated', 'authenticated', now()),
  ('00000000-0000-0000-0000-00000000000b', 's@rules.test', 'authenticated', 'authenticated', now()),
  ('00000000-0000-0000-0000-00000000000c', 't@rules.test', 'authenticated', 'authenticated', now()),
  ('00000000-0000-0000-0000-00000000000d', 'g@rules.test', 'authenticated', 'authenticated', now()),
  ('00000000-0000-0000-0000-00000000000e', 'q@rules.test', 'authenticated', 'authenticated', now()),
  ('00000000-0000-0000-0000-00000000000f', 's2@rules.test', 'authenticated', 'authenticated', now()),
  ('00000000-0000-0000-0000-000000000010', 'owner@rules.test', 'authenticated', 'authenticated', now()),
  ('00000000-0000-0000-0000-000000000011', 'new-teacher@rules.test', 'authenticated', 'authenticated', now()),
  ('00000000-0000-0000-0000-000000000012', 'new-proprietor@rules.test', 'authenticated', 'authenticated', now());

insert into public.school_member (school_id, user_id, full_name, email, role, must_change_password) values
  ('00000000-0000-0000-0000-0000000000aa', '00000000-0000-0000-0000-00000000000a', 'Pat Proprietor', 'p@rules.test', 'proprietor', false),
  ('00000000-0000-0000-0000-0000000000aa', '00000000-0000-0000-0000-00000000000b', 'Sam Admin', 's@rules.test', 'school_admin', false),
  ('00000000-0000-0000-0000-0000000000aa', '00000000-0000-0000-0000-00000000000c', 'Tola Teacher', 't@rules.test', 'teacher', true),
  ('00000000-0000-0000-0000-0000000000aa', '00000000-0000-0000-0000-00000000000d', 'Gbenga Gate', 'g@rules.test', 'gate_officer', false),
  ('00000000-0000-0000-0000-0000000000aa', '00000000-0000-0000-0000-00000000000f', 'Sade Admin', 's2@rules.test', 'school_admin', false),
  ('00000000-0000-0000-0000-0000000000bb', '00000000-0000-0000-0000-00000000000e', 'Quadri Proprietor', 'q@rules.test', 'proprietor', false);

insert into platform.owners (user_id, full_name) values ('00000000-0000-0000-0000-000000000010', 'Rules Owner');

create function pg_temp.act_as(p_user uuid) returns void language plpgsql as $$
begin
  execute 'reset role';
  perform set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated', 'aal', 'aal2')::text, true);
  execute 'set local role authenticated';
end $$;
grant execute on function pg_temp.act_as(uuid) to authenticated;

-- ---------- One proprietor per school ----------
select throws_ok($$insert into public.school_member (school_id, user_id, full_name, email, role)
  values ('00000000-0000-0000-0000-0000000000aa', '00000000-0000-0000-0000-000000000011', 'Second', 'x@rules.test', 'proprietor')$$,
  '23505', null, 'A school cannot have two active proprietors');
select throws_ok($$insert into public.school_member (school_id, user_id, full_name, email, role)
  values ('00000000-0000-0000-0000-0000000000bb', '00000000-0000-0000-0000-00000000000c', 'Twice', 't@rules.test', 'teacher')$$,
  '23505', null, 'One account can never belong to two schools');

-- ---------- Who may add whom ----------
select pg_temp.act_as('00000000-0000-0000-0000-00000000000a');  -- proprietor
select lives_ok($$select public.people_check_add('school_admin')$$, 'The proprietor can add a school admin');
select throws_ok($$select public.people_check_add('proprietor')$$, '42501', null,
  'Nobody at the school can add a proprietor (only the owner console can)');

select pg_temp.act_as('00000000-0000-0000-0000-00000000000b');  -- school admin
select lives_ok($$select public.people_check_add('teacher')$$, 'A school admin can add a teacher');
select throws_ok($$select public.people_check_add('school_admin')$$, '42501', null,
  'A school admin cannot add another school admin');
select lives_ok($$select public.people_add('00000000-0000-0000-0000-000000000011', 'Nkechi New', 'new-teacher@rules.test', null, 'teacher')$$,
  'A school admin adds a teacher');
select is((select must_change_password from public.school_member where user_id = '00000000-0000-0000-0000-000000000011'),
  true, 'A new account must choose a new password at first sign-in');
select throws_ok($$select public.people_add('00000000-0000-0000-0000-00000000000e', 'Steal', 'q@rules.test', null, 'teacher')$$,
  '42501', null, 'An account that already belongs to a school cannot be added again');
select throws_ok($$select public.people_add('00000000-0000-0000-0000-000000000010', 'Owner', 'owner@rules.test', null, 'teacher')$$,
  '42501', null, 'The platform owner''s account cannot be added to a school');

select pg_temp.act_as('00000000-0000-0000-0000-00000000000c');  -- teacher
select throws_ok($$select public.people_check_add('gate_officer')$$, '42501', null, 'A teacher cannot add anyone');

-- ---------- Who may change whom ----------
select pg_temp.act_as('00000000-0000-0000-0000-00000000000b');  -- school admin
select throws_ok($$select public.people_set_status('00000000-0000-0000-0000-00000000000a', 'disabled')$$,
  '42501', null, 'A school admin cannot switch off the proprietor');
select throws_ok($$select public.people_set_role('00000000-0000-0000-0000-00000000000f', 'teacher')$$,
  '42501', null, 'A school admin cannot change another school admin');
select throws_ok($$select public.people_set_status('00000000-0000-0000-0000-00000000000e', 'disabled')$$,
  'P0002', 'Person not found.', 'Someone at another school looks like someone who doesn''t exist');
select throws_ok($$select public.people_set_status('00000000-0000-0000-0000-00000000000b', 'disabled')$$,
  '42501', null, 'Nobody can switch off their own account');

select pg_temp.act_as('00000000-0000-0000-0000-00000000000a');  -- proprietor
select lives_ok($$select public.people_set_role('00000000-0000-0000-0000-00000000000d', 'teacher')$$,
  'The proprietor can change a gate officer into a teacher');
select lives_ok($$select public.people_set_role('00000000-0000-0000-0000-00000000000f', 'teacher')$$,
  'The proprietor can manage school admins');

-- ---------- Switching off is instant ----------
select pg_temp.act_as('00000000-0000-0000-0000-00000000000b');  -- school admin
select lives_ok($$select public.people_set_status('00000000-0000-0000-0000-00000000000c', 'disabled')$$,
  'A school admin switches a teacher off');
select pg_temp.act_as('00000000-0000-0000-0000-00000000000c');  -- the switched-off teacher
select is(public.my_school_id(), null, 'A switched-off account belongs to no school, instantly');
select is((select count(*)::int from public.school_member), 0, 'A switched-off account can read nothing');
select is((select count(*)::int from public.member_signed_in()), 0, 'A switched-off account cannot finish signing in');

-- ---------- Signing in at the right school's address ----------
select pg_temp.act_as('00000000-0000-0000-0000-00000000000a');  -- proprietor of school A
select is((select subdomain from public.member_signed_in()), 'rules-a', 'Sign-in tells the app which school the person belongs to');
select is((select count(*)::int from public.member_me('rules-b')), 0, 'At another school''s address the person is nobody');
select is((select full_name from public.member_me('rules-a')), 'Pat Proprietor', 'At their own school''s address they are recognised');

-- ---------- The audit log ----------
select is(
  (select array_agg(distinct action order by action) from public.audit_log where school_id = '00000000-0000-0000-0000-0000000000aa'),
  array['account_added', 'account_disabled', 'role_changed', 'signed_in'],
  'Every change to people, and every sign-in, is in the school''s audit log');

-- ---------- Owner console: proprietor ----------
select pg_temp.act_as('00000000-0000-0000-0000-00000000000a');  -- not the owner
select throws_ok($$select public.console_set_proprietor('00000000-0000-0000-0000-0000000000aa',
  '00000000-0000-0000-0000-000000000012', 'Nope', 'np@rules.test', null)$$, '42501', null,
  'Only the platform owner can set a proprietor');

select pg_temp.act_as('00000000-0000-0000-0000-000000000010');  -- the owner
select is(public.console_set_proprietor('00000000-0000-0000-0000-0000000000aa',
  '00000000-0000-0000-0000-000000000012', 'Ngozi New', 'new-proprietor@rules.test', null),
  '00000000-0000-0000-0000-00000000000a'::uuid,
  'The owner replaces the proprietor; the old one is handed back to be switched off');

reset role;
select ok(
  exists (select 1 from public.audit_log where school_id = '00000000-0000-0000-0000-0000000000aa'
          and action = 'proprietor_set' and by_platform_owner)
  and exists (select 1 from platform.audit_log where action = 'proprietor_set'),
  'Setting a proprietor is logged in the school''s log (as the owner) and in the console log');

select throws_ok($$delete from public.audit_log$$, '23001', null, 'The school audit log cannot be deleted, even by the database administrator');

select * from finish();
rollback;
