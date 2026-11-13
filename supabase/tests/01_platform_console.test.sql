-- Stage 1: schools, the owner console, and the console log.
begin;

create extension if not exists pgtap with schema extensions;

select plan(25);

-- Two throwaway sign-in accounts: the platform owner and a stranger.
insert into auth.users (id, email, aud, role)
values ('00000000-0000-0000-0000-00000000a001', 'pgtap-owner@wardwise.test', 'authenticated', 'authenticated'),
       ('00000000-0000-0000-0000-00000000a002', 'pgtap-stranger@wardwise.test', 'authenticated', 'authenticated');
insert into platform.owners (user_id, full_name)
values ('00000000-0000-0000-0000-00000000a001', 'Test Owner');

-- Act as someone signed in (or not), the way the app's requests do.
create function pg_temp.act_as(p_user uuid) returns void language plpgsql as $$
begin
  if p_user is null then
    perform set_config('role', 'anon', true);
    perform set_config('request.jwt.claims', '{"role":"anon"}', true);
  else
    perform set_config('role', 'authenticated', true);
    perform set_config('request.jwt.claims',
      json_build_object('sub', p_user, 'role', 'authenticated', 'aal', 'aal2')::text, true);
  end if;
end $$;
grant execute on function pg_temp.act_as(uuid) to anon, authenticated;

-- ---------- A visitor with no account ----------
select pg_temp.act_as(null);

select is((select name from public.school_public('samdeb')), 'Samdeb School',
  'A visitor sees an active school''s public details');
select is((select brand_color from public.school_public(' SAMDEB ')), '#065F46',
  'The web address is matched without caring about case or spaces');
select is((select count(*)::int from public.school_public('nope')), 0,
  'An unknown web address finds nothing');
select throws_ok('select * from public.console_list_schools()', '42501', null,
  'A visitor cannot use the console');
select throws_ok('select * from platform.schools', '42501', null,
  'A visitor cannot read the platform tables directly');

-- ---------- A signed-in stranger (not the owner) ----------
select pg_temp.act_as('00000000-0000-0000-0000-00000000a002');

select throws_ok('select * from public.console_list_schools()', '42501',
  'Only the platform owner can do this.', 'A stranger cannot list schools');
select throws_ok($$select public.console_add_school('Evil', 'Evil', 'evil', '#065F46', '#ECFDF5')$$,
  '42501', 'Only the platform owner can do this.', 'A stranger cannot add a school');
select throws_ok('select * from public.console_audit_log()', '42501',
  'Only the platform owner can do this.', 'A stranger cannot read the console log');
select throws_ok('select * from platform.audit_log', '42501', null,
  'A stranger cannot read the platform tables directly');

-- ---------- The platform owner ----------
select pg_temp.act_as('00000000-0000-0000-0000-00000000a001');

-- Other schools may exist from earlier browser-test runs, so check for the two demo ones.
select is((select count(*)::int from public.console_list_schools() where subdomain in ('samdeb', 'echelon')), 2,
  'The owner sees both demo schools');
select lives_ok($$select public.console_log_sign_in()$$, 'The owner''s sign-in is logged');
select lives_ok(
  $$select public.console_add_school('PgTap Academy', 'PgTap', 'PgTap-Academy', '#065f46', '#ecfdf5', '  ')$$,
  'The owner can add a school');
select is((select subdomain from public.console_list_schools() where name = 'PgTap Academy'), 'pgtap-academy',
  'The web address is saved in lowercase');
select throws_ok($$select public.console_add_school('Copy', 'Copy', 'samdeb', '#065F46', '#ECFDF5')$$,
  '23505', null, 'A web address already in use is refused');
select throws_ok($$select public.console_add_school('Bad', 'Bad', 'console', '#065F46', '#ECFDF5')$$,
  '23514', null, 'A reserved web address is refused');
select throws_ok($$select public.console_add_school('Bad', 'Bad', 'bad-colour', '#FFD700', '#ECFDF5')$$,
  '23514', null, 'A brand colour white text cannot be read on is refused');

select lives_ok($$
  select public.console_update_school(
    (select id from public.console_list_schools() where subdomain = 'pgtap-academy'),
    'PgTap Academy Lagos', 'PgTap', '#0A3D8F', '#EAF1FC', null)$$,
  'The owner can edit a school');
select lives_ok($$
  select public.console_set_school_status(
    (select id from public.console_list_schools() where subdomain = 'pgtap-academy'), 'disabled')$$,
  'The owner can disable a school');

select pg_temp.act_as(null);
select is((select count(*)::int from public.school_public('pgtap-academy')), 0,
  'A disabled school''s page shows nothing');

select pg_temp.act_as('00000000-0000-0000-0000-00000000a001');
select is(
  (select array_agg(action order by action) from public.console_audit_log()
   where actor_email = 'pgtap-owner@wardwise.test'),
  array['console_sign_in', 'school_added', 'school_disabled', 'school_updated'],
  'Every console action is in the log');

select throws_ok($$select public.platform_register_owner('00000000-0000-0000-0000-00000000a002', 'Nope')$$,
  '42501', null, 'Only the server''s secret key can register an owner (not a signed-in user)');

-- ---------- Even the database owner cannot erase history ----------
reset role;

select throws_ok($$delete from platform.schools where subdomain = 'pgtap-academy'$$,
  '23001', null, 'Schools can never be deleted');
select throws_ok($$update platform.audit_log set action = 'nothing'$$,
  '23001', null, 'Console log rows cannot be changed');
select throws_ok($$delete from platform.audit_log$$,
  '23001', null, 'Console log rows cannot be deleted');
select is((select actor_id from platform.audit_log
           where action = 'school_added' and details ->> 'subdomain' = 'pgtap-academy'),
  '00000000-0000-0000-0000-00000000a001'::uuid,
  'The log records who did it');

select * from finish();
rollback;
