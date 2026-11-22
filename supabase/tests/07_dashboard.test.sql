-- Design stage: the home page numbers count only the person's own school, and only admins see them.
begin;

create extension if not exists pgtap with schema extensions;

select plan(4);

insert into platform.schools (id, name, short_name, subdomain, brand_color, tint_color) values
  ('00000000-0000-0000-0000-0000000000aa', 'Dash School A', 'Dash A', 'dash-a', '#065F46', '#ECFDF5'),
  ('00000000-0000-0000-0000-0000000000bb', 'Dash School B', 'Dash B', 'dash-b', '#0A3D8F', '#EAF1FC');
insert into auth.users (id, email, aud, role, created_at) values
  ('00000000-0000-0000-0000-00000000000a', 'admin-a@dash.test', 'authenticated', 'authenticated', now()),
  ('00000000-0000-0000-0000-00000000000b', 'teacher-a@dash.test', 'authenticated', 'authenticated', now());
insert into public.school_member (school_id, user_id, full_name, email, role, must_change_password) values
  ('00000000-0000-0000-0000-0000000000aa', '00000000-0000-0000-0000-00000000000a', 'Ada Admin', 'admin-a@dash.test', 'school_admin', false),
  ('00000000-0000-0000-0000-0000000000aa', '00000000-0000-0000-0000-00000000000b', 'Tobi Teacher', 'teacher-a@dash.test', 'teacher', false);

insert into public.academic_year (id, school_id, name, starts_on, ends_on, is_current) values
  ('00000000-0000-0000-0000-0000000d0001', '00000000-0000-0000-0000-0000000000aa', '2026/2027', '2026-09-07', '2027-07-23', true),
  ('00000000-0000-0000-0000-0000000d0002', '00000000-0000-0000-0000-0000000000bb', '2026/2027', '2026-09-07', '2027-07-23', true);
insert into public.class (id, school_id, academic_year_id, level, arm) values
  ('00000000-0000-0000-0000-0000000d0011', '00000000-0000-0000-0000-0000000000aa', '00000000-0000-0000-0000-0000000d0001', 'jss1', 'A'),
  ('00000000-0000-0000-0000-0000000d0012', '00000000-0000-0000-0000-0000000000aa', '00000000-0000-0000-0000-0000000d0001', 'jss1', 'B'),
  ('00000000-0000-0000-0000-0000000d0021', '00000000-0000-0000-0000-0000000000bb', '00000000-0000-0000-0000-0000000d0002', 'jss1', 'A');
-- School A: two at school (one with a printed card and a consenting parent, one with nothing), one who left.
insert into public.student (id, school_id, admission_no, full_name, class_id, status) values
  ('00000000-0000-0000-0000-0000000d0031', '00000000-0000-0000-0000-0000000000aa', 'DA/1', 'Has Everything', '00000000-0000-0000-0000-0000000d0011', 'active'),
  ('00000000-0000-0000-0000-0000000d0032', '00000000-0000-0000-0000-0000000000aa', 'DA/2', 'Has Nothing', '00000000-0000-0000-0000-0000000d0011', 'active'),
  ('00000000-0000-0000-0000-0000000d0033', '00000000-0000-0000-0000-0000000000aa', 'DA/3', 'Left School', '00000000-0000-0000-0000-0000000d0011', 'withdrawn'),
  ('00000000-0000-0000-0000-0000000d0041', '00000000-0000-0000-0000-0000000000bb', 'DB/1', 'Other School', '00000000-0000-0000-0000-0000000d0021', 'active');
insert into public.guardian (id, school_id, full_name, phone, consent_on, consent_method) values
  ('00000000-0000-0000-0000-0000000d0051', '00000000-0000-0000-0000-0000000000aa', 'Agreed Parent', '+2348000000001', '2026-09-07', 'Paper form'),
  ('00000000-0000-0000-0000-0000000d0052', '00000000-0000-0000-0000-0000000000aa', 'Not Yet Parent', '+2348000000002', null, null),
  ('00000000-0000-0000-0000-0000000d0061', '00000000-0000-0000-0000-0000000000bb', 'Other Parent', '+2348000000003', null, null);
insert into public.student_guardian (school_id, student_id, guardian_id, relationship, is_primary) values
  ('00000000-0000-0000-0000-0000000000aa', '00000000-0000-0000-0000-0000000d0031', '00000000-0000-0000-0000-0000000d0051', 'mother', true),
  ('00000000-0000-0000-0000-0000000000aa', '00000000-0000-0000-0000-0000000d0031', '00000000-0000-0000-0000-0000000d0052', 'father', false),
  ('00000000-0000-0000-0000-0000000000bb', '00000000-0000-0000-0000-0000000d0041', '00000000-0000-0000-0000-0000000d0061', 'mother', true);
insert into public.card_token (school_id, student_id, token, printed_at) values
  ('00000000-0000-0000-0000-0000000000aa', '00000000-0000-0000-0000-0000000d0031', 'DASHAAAAAAAAAAAAAAAAAAAA', now());

create function pg_temp.act_as(p_user uuid) returns void language plpgsql as $$
begin
  execute 'reset role';
  perform set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated', 'aal', 'aal2')::text, true);
  execute 'set local role authenticated';
end $$;
grant execute on function pg_temp.act_as(uuid) to authenticated;

select pg_temp.act_as('00000000-0000-0000-0000-00000000000a');
select is((select row(students, classes, cards_to_print, without_consent, without_parent, has_year)::text
           from public.dashboard_summary()),
  '(2,2,1,1,1,t)',
  'An admin sees their own school''s numbers: students at school, classes, cards to print, parents without consent, students without a parent');
select is((select students from public.dashboard_summary()), 2, 'Students who left and other schools'' students are not counted');

select pg_temp.act_as('00000000-0000-0000-0000-00000000000b');
select throws_ok($$select * from public.dashboard_summary()$$, '42501', null, 'A teacher cannot see the school''s numbers');

reset role;
set local role anon;
select throws_ok($$select * from public.dashboard_summary()$$, '42501', null, 'A visitor cannot call it at all');

select * from finish();
rollback;
