-- Stage 10: two-step verification for proprietors and school admins. Until a sign-in has
-- passed the second step, the database gives them nothing of the school's; other roles are
-- unchanged. Backup codes, the proprietor's reset of an admin and the owner's reset of a
-- proprietor are all logged.
begin;

create extension if not exists pgtap with schema extensions;

select plan(26);

insert into platform.schools (id, name, short_name, subdomain, brand_color, tint_color) values
  ('00000000-0000-0000-0000-0000000000aa', 'Two Step A', 'Step A', 'step-a', '#065F46', '#ECFDF5'),
  ('00000000-0000-0000-0000-0000000000bb', 'Two Step B', 'Step B', 'step-b', '#0A3D8F', '#EAF1FC');
insert into auth.users (id, email, aud, role, created_at) values
  ('00000000-0000-0000-0000-00000000000a', 'prop-a@step.test', 'authenticated', 'authenticated', now()),
  ('00000000-0000-0000-0000-00000000000b', 'admin-a@step.test', 'authenticated', 'authenticated', now()),
  ('00000000-0000-0000-0000-00000000000c', 'teacher-a@step.test', 'authenticated', 'authenticated', now()),
  ('00000000-0000-0000-0000-00000000000d', 'admin-b@step.test', 'authenticated', 'authenticated', now()),
  ('00000000-0000-0000-0000-00000000000e', 'owner@step.test', 'authenticated', 'authenticated', now());
insert into public.school_member (school_id, user_id, full_name, email, role, must_change_password) values
  ('00000000-0000-0000-0000-0000000000aa', '00000000-0000-0000-0000-00000000000a', 'Pat Proprietor', 'prop-a@step.test', 'proprietor', false),
  ('00000000-0000-0000-0000-0000000000aa', '00000000-0000-0000-0000-00000000000b', 'Ada Admin', 'admin-a@step.test', 'school_admin', false),
  ('00000000-0000-0000-0000-0000000000aa', '00000000-0000-0000-0000-00000000000c', 'Tobi Teacher', 'teacher-a@step.test', 'teacher', false),
  ('00000000-0000-0000-0000-0000000000bb', '00000000-0000-0000-0000-00000000000d', 'Bola Admin', 'admin-b@step.test', 'school_admin', false);
insert into platform.owners (user_id, full_name) values ('00000000-0000-0000-0000-00000000000e', 'Step Owner');
insert into public.student (school_id, admission_no, full_name) values
  ('00000000-0000-0000-0000-0000000000aa', 'SA/001', 'Tolu Bello');
-- The admin and proprietor have a working authenticator.
insert into auth.mfa_factors (id, user_id, friendly_name, factor_type, status, created_at, updated_at) values
  (gen_random_uuid(), '00000000-0000-0000-0000-00000000000a', 'Pat phone', 'totp', 'verified', now(), now()),
  (gen_random_uuid(), '00000000-0000-0000-0000-00000000000b', 'Ada phone', 'totp', 'verified', now(), now());

-- p_aal: 'aal1' after the password only, 'aal2' after the second step.
create function pg_temp.act_as(p_user uuid, p_aal text) returns void language plpgsql as $$
begin
  execute 'reset role';
  perform set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated', 'aal', p_aal)::text, true);
  execute 'set local role authenticated';
end $$;
grant execute on function pg_temp.act_as(uuid, text) to authenticated;

-- ---------- Password only ----------
select pg_temp.act_as('00000000-0000-0000-0000-00000000000b', 'aal1');
select is((select two_step from public.member_me('step-a')), 'verify', 'After the password, an admin with an authenticator is asked for the code');
select is((select count(*)::int from public.student), 0, 'Before the second step, an admin sees no students');
select is((select count(*)::int from public.school_member), 0, 'Nor the school''s people');
select throws_ok($$select * from public.today_overview()$$, '42501', null, 'Nor the Today dashboard');
select throws_ok($$select public.two_step_backup_codes_new()$$, '42501', null, 'And can''t make backup codes');
select is((select count(*)::int from public.member_signed_in()), 1, 'The sign-in itself still works and is logged');

select pg_temp.act_as('00000000-0000-0000-0000-00000000000c', 'aal1');
select is((select two_step from public.member_me('step-a')), 'not_needed', 'Teachers don''t use two-step');
select is((public.my_membership()).role::text, 'teacher', 'And are signed in to their school with a password');

-- ---------- After the second step ----------
select pg_temp.act_as('00000000-0000-0000-0000-00000000000b', 'aal2');
select is((select two_step from public.member_me('step-a')), 'done', 'After the code, the admin is fully signed in');
select is((select count(*)::int from public.student), 1, 'And sees the school''s students');
create temporary table codes as select unnest(public.two_step_backup_codes_new()) as code;
select is((select count(distinct code)::int from codes), 10, 'Setting up gives 10 different backup codes');
select ok((select bool_and(code ~ '^[A-HJKMNP-Z2-9]{4}-[A-HJKMNP-Z2-9]{4}$') from codes), 'Each looks like ABCD-2345, with no look-alike letters');
select is(public.two_step_backup_codes_left(), 10, 'All 10 are left');
reset role;
select is((select count(*)::int from public.two_step_backup_code where code_hash in (select code from codes)), 0,
  'Codes are kept only as hashes');
grant select on codes to authenticated;

-- ---------- A lost phone: a backup code ----------
select pg_temp.act_as('00000000-0000-0000-0000-00000000000b', 'aal1');
select is(public.two_step_use_backup_code('WRNG-CODE'), false, 'A wrong backup code does nothing');
select is(public.two_step_use_backup_code(lower(replace((select min(code) from codes), '-', ' '))), true,
  'A right one works, typed in any case and spacing');
select is((select two_step from public.member_me('step-a')), 'setup', 'The old authenticator is removed, so a new one is set up');
select is(public.two_step_use_backup_code((select min(code) from codes)), false, 'Each code works only once');
reset role;
select is((select array_agg(action order by action) from public.audit_log
            where actor_id = '00000000-0000-0000-0000-00000000000b' and action like 'two_step%'),
  array['two_step_backup_used', 'two_step_backup_wrong', 'two_step_backup_wrong', 'two_step_set_up'],
  'Setting up, wrong codes and used codes are all in the audit log');
insert into public.audit_log (school_id, actor_id, actor_name, action)
  select '00000000-0000-0000-0000-0000000000aa', '00000000-0000-0000-0000-00000000000b', 'Ada Admin', 'two_step_backup_wrong'
  from generate_series(1, 3);
select pg_temp.act_as('00000000-0000-0000-0000-00000000000b', 'aal1');
select throws_ok($$select public.two_step_use_backup_code('ABCD-EFGH')$$, 'P0001',
  'Too many wrong backup codes. Wait an hour, or ask for your two-step to be reset.', 'After 5 wrong codes in an hour, tries stop');

-- ---------- Resets ----------
reset role;
insert into auth.mfa_factors (id, user_id, friendly_name, factor_type, status, created_at, updated_at) values
  (gen_random_uuid(), '00000000-0000-0000-0000-00000000000b', 'Ada new phone', 'totp', 'verified', now(), now());
select pg_temp.act_as('00000000-0000-0000-0000-00000000000b', 'aal2');
select throws_ok($$select public.people_reset_two_step('00000000-0000-0000-0000-00000000000a')$$, '42501', null,
  'An admin can''t reset the proprietor''s two-step');
select pg_temp.act_as('00000000-0000-0000-0000-00000000000d', 'aal2');
select throws_ok($$select public.people_reset_two_step('00000000-0000-0000-0000-00000000000b')$$, null, null,
  'Another school''s admin can''t reset it either');
select pg_temp.act_as('00000000-0000-0000-0000-00000000000a', 'aal2');
select lives_ok($$select public.people_reset_two_step('00000000-0000-0000-0000-00000000000b')$$, 'The proprietor resets an admin''s two-step');
select is(public.people_two_step_status('00000000-0000-0000-0000-00000000000b'), false, 'The admin has no authenticator now');
select throws_ok($$select public.console_reset_two_step('00000000-0000-0000-0000-0000000000aa')$$, '42501', null,
  'Only the Wardwise platform owner resets a proprietor''s two-step');
select pg_temp.act_as('00000000-0000-0000-0000-00000000000e', 'aal1');
select public.console_reset_two_step('00000000-0000-0000-0000-0000000000aa');
reset role;
select is((select count(*)::int from public.audit_log
            where school_id = '00000000-0000-0000-0000-0000000000aa' and action = 'two_step_reset' and by_platform_owner
              and target_user_id = '00000000-0000-0000-0000-00000000000a')
          + (select count(*)::int from auth.mfa_factors where user_id = '00000000-0000-0000-0000-00000000000a'), 1,
  'The owner''s reset removes the proprietor''s authenticator and is in the school''s log');

select * from finish();
rollback;
