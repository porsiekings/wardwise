-- Stage 5: ID cards. Tokens are long, random and unique; only admins see cards; reissue
-- blocks the old card at once; another school can do nothing; everything is logged.
begin;

create extension if not exists pgtap with schema extensions;

select plan(18);

insert into platform.schools (id, name, short_name, subdomain, brand_color, tint_color) values
  ('00000000-0000-0000-0000-0000000000aa', 'Card School A', 'Card A', 'card-a', '#065F46', '#ECFDF5'),
  ('00000000-0000-0000-0000-0000000000bb', 'Card School B', 'Card B', 'card-b', '#0A3D8F', '#EAF1FC');

insert into auth.users (id, email, aud, role, created_at) values
  ('00000000-0000-0000-0000-00000000000a', 'admin-a@card.test', 'authenticated', 'authenticated', now()),
  ('00000000-0000-0000-0000-00000000000b', 'teacher-a@card.test', 'authenticated', 'authenticated', now()),
  ('00000000-0000-0000-0000-00000000000c', 'gate-a@card.test', 'authenticated', 'authenticated', now()),
  ('00000000-0000-0000-0000-00000000000d', 'parent-a@card.test', 'authenticated', 'authenticated', now()),
  ('00000000-0000-0000-0000-00000000000e', 'admin-b@card.test', 'authenticated', 'authenticated', now());

insert into public.school_member (school_id, user_id, full_name, email, role, must_change_password) values
  ('00000000-0000-0000-0000-0000000000aa', '00000000-0000-0000-0000-00000000000a', 'Ada Admin', 'admin-a@card.test', 'school_admin', false),
  ('00000000-0000-0000-0000-0000000000aa', '00000000-0000-0000-0000-00000000000b', 'Tobi Teacher', 'teacher-a@card.test', 'teacher', false),
  ('00000000-0000-0000-0000-0000000000aa', '00000000-0000-0000-0000-00000000000c', 'Gbenga Gate', 'gate-a@card.test', 'gate_officer', false),
  ('00000000-0000-0000-0000-0000000000bb', '00000000-0000-0000-0000-00000000000e', 'Bola Admin', 'admin-b@card.test', 'school_admin', false);

insert into public.academic_year (id, school_id, name, starts_on, ends_on, is_current) values
  ('00000000-0000-0000-0000-0000000c0001', '00000000-0000-0000-0000-0000000000aa', '2026/2027', '2026-09-07', '2027-07-23', true);
insert into public.class (id, school_id, academic_year_id, level, arm, class_teacher_id) values
  ('00000000-0000-0000-0000-0000000c0011', '00000000-0000-0000-0000-0000000000aa', '00000000-0000-0000-0000-0000000c0001', 'jss1', 'A', '00000000-0000-0000-0000-00000000000b'),
  ('00000000-0000-0000-0000-0000000c0012', '00000000-0000-0000-0000-0000000000aa', '00000000-0000-0000-0000-0000000c0001', 'jss2', 'A', null);
insert into public.student (id, school_id, admission_no, full_name, class_id, status) values
  ('00000000-0000-0000-0000-0000000c0021', '00000000-0000-0000-0000-0000000000aa', 'CA/001', 'Tolu Bello', '00000000-0000-0000-0000-0000000c0011', 'active'),
  ('00000000-0000-0000-0000-0000000c0022', '00000000-0000-0000-0000-0000000000aa', 'CA/002', 'Femi Bello', '00000000-0000-0000-0000-0000000c0012', 'active'),
  ('00000000-0000-0000-0000-0000000c0023', '00000000-0000-0000-0000-0000000000aa', 'CA/003', 'Gone Student', '00000000-0000-0000-0000-0000000c0011', 'withdrawn');
insert into public.guardian (id, school_id, full_name, phone) values
  ('00000000-0000-0000-0000-0000000c0031', '00000000-0000-0000-0000-0000000000aa', 'Funke Bello', '+2348000000001');
insert into public.student_guardian (school_id, student_id, guardian_id, relationship, is_primary) values
  ('00000000-0000-0000-0000-0000000000aa', '00000000-0000-0000-0000-0000000c0021', '00000000-0000-0000-0000-0000000c0031', 'mother', true);
insert into public.school_member (school_id, user_id, full_name, phone, role, guardian_id, must_change_password) values
  ('00000000-0000-0000-0000-0000000000aa', '00000000-0000-0000-0000-00000000000d', 'Funke Bello', '+2348000000001', 'parent', '00000000-0000-0000-0000-0000000c0031', false);

create function pg_temp.act_as(p_user uuid) returns void language plpgsql as $$
begin
  execute 'reset role';
  perform set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated', 'aal', 'aal2')::text, true);
  execute 'set local role authenticated';
end $$;
grant execute on function pg_temp.act_as(uuid) to authenticated;

-- ---------- Tokens ----------
select ok((select bool_and(t ~ '^[ABCDEFGHJKMNPQRSTUVWXYZ23456789]{24}$')
           from (select platform.new_card_token() t from generate_series(1, 200)) x),
  'Tokens are 24 characters with no look-alike letters (rule 3: at least 20)');
select is((select count(distinct t)::int from (select platform.new_card_token() t from generate_series(1, 5000)) x), 5000,
  '5,000 new tokens are all different');

-- ---------- Issuing ----------
select pg_temp.act_as('00000000-0000-0000-0000-00000000000a');
select is(public.cards_issue_missing(), 2, 'An admin makes cards for every student at school without one (not for leavers)');
select is(public.cards_issue_missing(), 0, 'Running it again makes no extra cards');
select is((select with_card from public.cards_summary()), 2, 'The summary counts students with a card');
select throws_ok($$select public.card_issue('00000000-0000-0000-0000-0000000c0021')$$, '23505',
  'This student already has a working card.', 'A student can never have two working cards');

-- ---------- Reissue (FR-4.4) ----------
reset role;
create temp table old_card as
  select token from public.card_token where student_id = '00000000-0000-0000-0000-0000000c0021' and status = 'active';
grant select on old_card to authenticated;
select pg_temp.act_as('00000000-0000-0000-0000-00000000000a');
select lives_ok($$select public.card_reissue('00000000-0000-0000-0000-0000000c0021', 'lost')$$, 'An admin reissues a lost card');
reset role;
select is((select status || ' ' || blocked_reason from public.card_token where token = (select token from old_card)), 'blocked lost',
  'The old card is blocked at once, with the reason kept');
select is((select count(*)::int from public.card_token
            where student_id = '00000000-0000-0000-0000-0000000c0021' and status = 'active'
              and token <> (select token from old_card)), 1, 'A new card with a new code is made in the same step');
select throws_ok($$update public.card_token set status = 'active', blocked_at = null, blocked_reason = null
                   where token = (select token from old_card)$$, '42501', null,
  'A blocked card can never be switched back on');
select throws_ok($$delete from public.card_token where token = (select token from old_card)$$, '42501', null,
  'Cards are never deleted');

-- ---------- Printing ----------
select pg_temp.act_as('00000000-0000-0000-0000-00000000000a');
select is((select array_agg(full_name) from public.cards_for_print('class', '00000000-0000-0000-0000-0000000c0011', null)),
  array['Tolu Bello'], 'Printing a class gives that class''s working cards only');
select is((select array_agg(full_name) from public.cards_for_print('unprinted', null, null)), array['Femi Bello'],
  '"Not printed yet" gives only cards never printed');

-- ---------- Nobody else ----------
select pg_temp.act_as('00000000-0000-0000-0000-00000000000b');
select is((select count(*)::int from public.card_token), 0, 'A teacher sees no cards');
select pg_temp.act_as('00000000-0000-0000-0000-00000000000c');
select is((select count(*)::int from public.card_token), 0, 'A gate officer sees no card codes (the gate checks them in Stage 6)');
select pg_temp.act_as('00000000-0000-0000-0000-00000000000d');
select throws_ok($$select * from public.cards_for_print('all', null, null)$$, '42501', null, 'A parent cannot print cards');
select pg_temp.act_as('00000000-0000-0000-0000-00000000000e');
select throws_ok($$select public.card_reissue('00000000-0000-0000-0000-0000000c0022', 'lost')$$, 'P0002', 'Student not found.',
  'Another school''s admin cannot reissue: the student looks like they don''t exist');

-- ---------- The audit log ----------
reset role;
select is((select array_agg(action order by action) from public.audit_log
            where school_id = '00000000-0000-0000-0000-0000000000aa' and action like 'card%'),
  array['card_reissued', 'cards_issued', 'cards_printed', 'cards_printed'], 'Every issue, reissue and print is in the audit log');

select * from finish();
rollback;
