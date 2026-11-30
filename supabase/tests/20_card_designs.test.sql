-- Step 10: ID card designs. Every school starts on Classic; only the proprietor or an admin
-- changes it; another school's choice is untouched; the change is logged; nonsense is refused.
begin;

create extension if not exists pgtap with schema extensions;

select plan(11);

insert into platform.schools (id, name, short_name, subdomain, brand_color, tint_color) values
  ('00000000-0000-0000-0000-0000000000aa', 'Card School A', 'Card A', 'card-a', '#065F46', '#ECFDF5'),
  ('00000000-0000-0000-0000-0000000000bb', 'Card School B', 'Card B', 'card-b', '#0A3D8F', '#EAF1FC');
insert into auth.users (id, email, aud, role, created_at) values
  ('00000000-0000-0000-0000-00000000000a', 'admin-a@card.test', 'authenticated', 'authenticated', now()),
  ('00000000-0000-0000-0000-00000000000b', 'owner-a@card.test', 'authenticated', 'authenticated', now()),
  ('00000000-0000-0000-0000-00000000000c', 'teacher-a@card.test', 'authenticated', 'authenticated', now()),
  ('00000000-0000-0000-0000-0000000000b1', 'admin-b@card.test', 'authenticated', 'authenticated', now());
insert into public.school_member (school_id, user_id, full_name, email, role, must_change_password) values
  ('00000000-0000-0000-0000-0000000000aa', '00000000-0000-0000-0000-00000000000a', 'Ada Admin', 'admin-a@card.test', 'school_admin', false),
  ('00000000-0000-0000-0000-0000000000aa', '00000000-0000-0000-0000-00000000000b', 'Olu Owner', 'owner-a@card.test', 'proprietor', false),
  ('00000000-0000-0000-0000-0000000000aa', '00000000-0000-0000-0000-00000000000c', 'Tobi Teacher', 'teacher-a@card.test', 'teacher', false),
  ('00000000-0000-0000-0000-0000000000bb', '00000000-0000-0000-0000-0000000000b1', 'Bayo Admin', 'admin-b@card.test', 'school_admin', false);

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

select pg_temp.act_as('00000000-0000-0000-0000-00000000000c');
select is(public.card_design(), 'classic', 'Every school starts on Classic');
select throws_ok($$select public.card_design_set('crest')$$, '42501', null, 'A teacher can''t change the design');

select pg_temp.act_as('00000000-0000-0000-0000-00000000000a');
select throws_ok($$select public.card_design_set('sparkly')$$, '23514', null, 'Only the four designs are allowed');
select throws_ok($$select public.card_design_set(null)$$, '23514', null, 'A design must be chosen');
select lives_ok($$select public.card_design_set('crest')$$, 'An admin chooses Crest');
select is(public.card_design(), 'crest', 'and the school now uses Crest');

select pg_temp.act_as('00000000-0000-0000-0000-00000000000b');
select lives_ok($$select public.card_design_set('portrait')$$, 'The proprietor chooses Portrait');
select lives_ok($$select public.card_design_set('portrait')$$, 'Choosing the same design again changes nothing');

select pg_temp.act_as('00000000-0000-0000-0000-0000000000b1');
select is(public.card_design(), 'classic', 'Another school''s design is untouched');

select pg_temp.act_as('00000000-0000-0000-0000-00000000000c');
select is(public.card_design(), 'portrait', 'Staff see the design their school chose');

select is(pg_temp.count_of($$select count(*) from public.audit_log where school_id = '00000000-0000-0000-0000-0000000000aa'
                             and action = 'card_design_changed'$$),
  2::bigint, 'Each real change is logged once');

select * from finish();
rollback;
