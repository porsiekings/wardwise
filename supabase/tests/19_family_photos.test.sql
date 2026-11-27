-- Step 9: photos by parents. A parent sets their own photo and banner; sends a photo of their own
-- child only, with consent; only the school decides; approving makes it the child's photo; turning
-- it down keeps the reason; nobody else sees the requests; every step is logged.
begin;

create extension if not exists pgtap with schema extensions;

select plan(20);

insert into platform.schools (id, name, short_name, subdomain, brand_color, tint_color) values
  ('00000000-0000-0000-0000-0000000000aa', 'Photo School A', 'Pho A', 'pho-a', '#065F46', '#ECFDF5'),
  ('00000000-0000-0000-0000-0000000000bb', 'Photo School B', 'Pho B', 'pho-b', '#0A3D8F', '#EAF1FC');
insert into auth.users (id, email, aud, role, created_at) values
  ('00000000-0000-0000-0000-00000000000a', 'admin-a@pho.test', 'authenticated', 'authenticated', now()),
  ('00000000-0000-0000-0000-00000000000c', 'teacher-a@pho.test', 'authenticated', 'authenticated', now()),
  ('00000000-0000-0000-0000-00000000000e', 'parent1-a@pho.test', 'authenticated', 'authenticated', now()),
  ('00000000-0000-0000-0000-00000000000f', 'parent2-a@pho.test', 'authenticated', 'authenticated', now()),
  ('00000000-0000-0000-0000-0000000000b1', 'admin-b@pho.test', 'authenticated', 'authenticated', now());
insert into public.guardian (id, school_id, full_name, phone) values
  ('00000000-0000-0000-0000-0000000e0031', '00000000-0000-0000-0000-0000000000aa', 'Funke Bello', '+2348000000301'),
  ('00000000-0000-0000-0000-0000000e0032', '00000000-0000-0000-0000-0000000000aa', 'Nkem Okoro', '+2348000000302');
insert into public.student (id, school_id, admission_no, full_name) values
  ('00000000-0000-0000-0000-0000000e0021', '00000000-0000-0000-0000-0000000000aa', 'PH/001', 'Tolu Bello'),
  ('00000000-0000-0000-0000-0000000e0022', '00000000-0000-0000-0000-0000000000aa', 'PH/002', 'Femi Okoro');
insert into public.student_guardian (school_id, student_id, guardian_id, relationship, is_primary) values
  ('00000000-0000-0000-0000-0000000000aa', '00000000-0000-0000-0000-0000000e0021', '00000000-0000-0000-0000-0000000e0031', 'mother', true),
  ('00000000-0000-0000-0000-0000000000aa', '00000000-0000-0000-0000-0000000e0022', '00000000-0000-0000-0000-0000000e0032', 'mother', true);
insert into public.school_member (school_id, user_id, full_name, email, role, guardian_id, must_change_password) values
  ('00000000-0000-0000-0000-0000000000aa', '00000000-0000-0000-0000-00000000000a', 'Ada Admin', 'admin-a@pho.test', 'school_admin', null, false),
  ('00000000-0000-0000-0000-0000000000aa', '00000000-0000-0000-0000-00000000000c', 'Tobi Teacher', 'teacher-a@pho.test', 'teacher', null, false),
  ('00000000-0000-0000-0000-0000000000aa', '00000000-0000-0000-0000-00000000000e', 'Funke Bello', 'parent1-a@pho.test', 'parent', '00000000-0000-0000-0000-0000000e0031', false),
  ('00000000-0000-0000-0000-0000000000aa', '00000000-0000-0000-0000-00000000000f', 'Nkem Okoro', 'parent2-a@pho.test', 'parent', '00000000-0000-0000-0000-0000000e0032', false),
  ('00000000-0000-0000-0000-0000000000bb', '00000000-0000-0000-0000-0000000000b1', 'Bayo Admin', 'admin-b@pho.test', 'school_admin', null, false);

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

-- Paths as the app makes them.
create function pg_temp.mine(p_user text) returns text language sql as $$
  select '00000000-0000-0000-0000-0000000000aa/' || p_user || '/' || gen_random_uuid() || '.webp'
$$;
create function pg_temp.req(p_student text) returns text language sql as $$
  select '00000000-0000-0000-0000-0000000000aa/requests/' || p_student || '/' || gen_random_uuid() || '.webp'
$$;
grant execute on function pg_temp.mine(text) to authenticated;
grant execute on function pg_temp.req(text) to authenticated;

-- ---------- The parent's own photo and banner ----------
select pg_temp.act_as('00000000-0000-0000-0000-00000000000e');
select lives_ok($$select public.member_set_photo(pg_temp.mine('00000000-0000-0000-0000-00000000000e'))$$, 'A parent adds their own photo');
select throws_ok($$select public.member_set_photo(pg_temp.mine('00000000-0000-0000-0000-00000000000f'))$$, '23514', null,
  'but not into another parent''s folder');
select lives_ok($$select public.member_set_banner(pg_temp.mine('00000000-0000-0000-0000-00000000000e'))$$, 'A parent adds a banner');
select pg_temp.act_as('00000000-0000-0000-0000-00000000000c');
select throws_ok($$select public.member_set_banner(pg_temp.mine('00000000-0000-0000-0000-00000000000c'))$$, '42501', null, 'Banners are for parents');

-- ---------- Sending a child's photo ----------
select pg_temp.act_as('00000000-0000-0000-0000-00000000000e');
select throws_ok($$select public.photo_request_add('00000000-0000-0000-0000-0000000e0021', pg_temp.req('00000000-0000-0000-0000-0000000e0021'), false)$$,
  '23514', null, 'Consent is required');
select lives_ok($$select public.photo_request_add('00000000-0000-0000-0000-0000000e0021', pg_temp.req('00000000-0000-0000-0000-0000000e0021'), true)$$,
  'A parent sends a photo of their own child, with consent');
select throws_ok($$select public.photo_request_add('00000000-0000-0000-0000-0000000e0022', pg_temp.req('00000000-0000-0000-0000-0000000e0022'), true)$$,
  '42501', null, 'but never of another child');
select isnt((select public.photo_request_add('00000000-0000-0000-0000-0000000e0021', pg_temp.req('00000000-0000-0000-0000-0000000e0021'), true)), null,
  'A new photo replaces the one waiting, and hands back its file for deleting');
select is((select count(*) from public.photo_request where status = 'waiting'), 1::bigint, 'One photo waiting per child');

select pg_temp.act_as('00000000-0000-0000-0000-00000000000f');
select is((select count(*) from public.photo_request), 0::bigint, 'Another parent sees no requests');
select pg_temp.act_as('00000000-0000-0000-0000-00000000000c');
select is((select count(*) from public.photo_request), 0::bigint, 'A teacher sees no requests');
select throws_ok($$select public.photo_request_decide((select id from public.photo_request limit 1), true, null)$$, '42501', null, 'and can''t decide');
select pg_temp.act_as('00000000-0000-0000-0000-0000000000b1');
select is((select count(*) from public.photo_request) + (select count(*) from public.photo_requests_waiting()), 0::bigint, 'Another school sees nothing');

-- ---------- The school decides ----------
select pg_temp.act_as('00000000-0000-0000-0000-00000000000a');
select is((select student_name from public.photo_requests_waiting()), 'Tolu Bello', 'The admin sees Tolu''s photo waiting');
select lives_ok($$select public.photo_request_decide((select id from public.photo_requests_waiting() limit 1), true, null)$$, 'and approves it');
select is(pg_temp.count_of($$select count(*) from public.student where id = '00000000-0000-0000-0000-0000000e0021' and photo_path like '%/requests/%'$$),
  1::bigint, 'It is now Tolu''s photo');
select is(pg_temp.count_of($$select count(*) from public.audit_log where school_id = '00000000-0000-0000-0000-0000000000aa'
                               and action in ('photo_requested', 'photo_approved', 'student_photo_changed')$$),
  4::bigint, 'Sending (twice), approving and the photo change are all logged');

select pg_temp.act_as('00000000-0000-0000-0000-00000000000e');
select lives_ok($$select public.photo_request_add('00000000-0000-0000-0000-0000000e0021', pg_temp.req('00000000-0000-0000-0000-0000000e0021'), true)$$, 'The parent sends another');
select pg_temp.act_as('00000000-0000-0000-0000-00000000000a');
select throws_ok($$select public.photo_request_decide((select id from public.photo_requests_waiting() limit 1), false, '')$$, '23514', null,
  'Turning it down needs a reason');
select pg_temp.act_as('00000000-0000-0000-0000-00000000000a');
select public.photo_request_decide((select id from public.photo_requests_waiting() limit 1), false, 'Face not clear');
select pg_temp.act_as('00000000-0000-0000-0000-00000000000e');
select is((select reason from public.photo_request where status = 'rejected'), 'Face not clear', 'The parent sees why');

select * from finish();
rollback;
