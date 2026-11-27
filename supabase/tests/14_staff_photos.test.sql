-- Stage 10c-3: staff photos. Each staff member sets their own; the proprietor and admins can
-- change or remove the photo of someone they manage, only at their own school. Photos sit in a
-- private folder per school and per person. Parents and students are not asked. Every change
-- is logged.
begin;

create extension if not exists pgtap with schema extensions;

select plan(24);

insert into platform.schools (id, name, short_name, subdomain, brand_color, tint_color) values
  ('00000000-0000-0000-0000-0000000000aa', 'Photo A', 'Photo A', 'photo-a', '#065F46', '#ECFDF5'),
  ('00000000-0000-0000-0000-0000000000bb', 'Photo B', 'Photo B', 'photo-b', '#0A3D8F', '#EAF1FC');
insert into auth.users (id, email, aud, role, created_at) values
  ('00000000-0000-0000-0000-00000000000a', 'prop-a@photo.test', 'authenticated', 'authenticated', now()),
  ('00000000-0000-0000-0000-00000000000c', 'teacher-a@photo.test', 'authenticated', 'authenticated', now()),
  ('00000000-0000-0000-0000-00000000000d', 'gate-a@photo.test', 'authenticated', 'authenticated', now()),
  ('00000000-0000-0000-0000-00000000000f', 'parent-a@photo.test', 'authenticated', 'authenticated', now()),
  ('00000000-0000-0000-0000-00000000000b', 'teacher-b@photo.test', 'authenticated', 'authenticated', now());
insert into public.school_member (school_id, user_id, full_name, email, role, must_change_password) values
  ('00000000-0000-0000-0000-0000000000aa', '00000000-0000-0000-0000-00000000000a', 'Pat Proprietor', 'prop-a@photo.test', 'proprietor', false),
  ('00000000-0000-0000-0000-0000000000aa', '00000000-0000-0000-0000-00000000000c', 'Tobi Teacher', 'teacher-a@photo.test', 'teacher', false),
  ('00000000-0000-0000-0000-0000000000aa', '00000000-0000-0000-0000-00000000000d', 'Gbenga Gate', 'gate-a@photo.test', 'gate_officer', false),
  ('00000000-0000-0000-0000-0000000000aa', '00000000-0000-0000-0000-00000000000f', 'Pam Parent', 'parent-a@photo.test', 'parent', false),
  ('00000000-0000-0000-0000-0000000000bb', '00000000-0000-0000-0000-00000000000b', 'Bisi Teacher', 'teacher-b@photo.test', 'teacher', false);
-- The proprietor has passed two-step.
insert into auth.mfa_factors (id, user_id, friendly_name, factor_type, status, created_at, updated_at) values
  (gen_random_uuid(), '00000000-0000-0000-0000-00000000000a', 'Pat phone', 'totp', 'verified', now(), now());

create function pg_temp.act_as(p_user uuid, p_aal text default 'aal2') returns void language plpgsql as $$
begin
  execute 'reset role';
  perform set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated', 'aal', p_aal)::text, true);
  execute 'set local role authenticated';
end $$;
grant execute on function pg_temp.act_as(uuid, text) to authenticated;

-- Paths: {school}/{person}/{random}.{ext}
create function pg_temp.path(p_school text, p_user text, p_ext text default 'webp') returns text language sql as $$
  select '00000000-0000-0000-0000-0000000000' || p_school || '/00000000-0000-0000-0000-0000000000' || p_user
         || '/11111111-2222-3333-4444-555555555555.' || p_ext
$$;
grant execute on function pg_temp.path(text, text, text) to authenticated;

-- ---------- A teacher and their own photo ----------
select pg_temp.act_as('00000000-0000-0000-0000-00000000000c');
select lives_ok(format($$insert into storage.objects (bucket_id, name) values ('staff-photos', %L)$$, pg_temp.path('aa', '0c')),
  'A teacher can store a photo in their own folder');
select throws_ok(format($$insert into storage.objects (bucket_id, name) values ('staff-photos', %L)$$, pg_temp.path('aa', '0d')),
  '42501', null, 'But not in a colleague''s folder');
select throws_ok(format($$insert into storage.objects (bucket_id, name) values ('staff-photos', %L)$$, pg_temp.path('bb', '0c')),
  '42501', null, 'Nor in another school''s folder');
select is(public.member_set_photo(pg_temp.path('aa', '0c')), null, 'A teacher sets their own photo (no photo before)');
select is((select photo_path from public.member_me('photo-a')), pg_temp.path('aa', '0c'), 'And sees it as their own');
select throws_ok(format($$select public.member_set_photo(%L)$$, pg_temp.path('aa', '0d')),
  '23514', null, 'A teacher can''t set someone else''s photo as their own');
select throws_ok($$select public.member_set_photo('00000000-0000-0000-0000-0000000000aa/00000000-0000-0000-0000-00000000000c/../x.webp')$$,
  '23514', null, 'A photo outside the right place is refused');
select throws_ok(format($$select public.member_set_photo(%L)$$, pg_temp.path('aa', '0c', 'svg')),
  '23514', null, 'Only photo files are accepted');
select throws_ok(format($$select public.people_set_photo('00000000-0000-0000-0000-00000000000d', %L)$$, pg_temp.path('aa', '0d')),
  '42501', null, 'A teacher can''t change a colleague''s photo');
select is((select count(*)::int from storage.objects where bucket_id = 'staff-photos'), 1, 'A teacher sees only their own photo file');

-- ---------- Parents (step 9): their own folder only ----------
select pg_temp.act_as('00000000-0000-0000-0000-00000000000f');
select lives_ok(format($$insert into storage.objects (bucket_id, name) values ('staff-photos', %L)$$, pg_temp.path('aa', '0f')),
  'A parent may store their own photo now (step 9)');
select throws_ok(format($$insert into storage.objects (bucket_id, name) values ('staff-photos', %L)$$, pg_temp.path('aa', '0c')),
  '42501', null, 'but never in a staff member''s folder');

-- ---------- The proprietor ----------
select pg_temp.act_as('00000000-0000-0000-0000-00000000000a');
select lives_ok(format($$insert into storage.objects (bucket_id, name) values ('staff-photos', %L)$$, pg_temp.path('aa', '0d')),
  'The proprietor can store a photo for a staff member');
select is(public.people_set_photo('00000000-0000-0000-0000-00000000000d', pg_temp.path('aa', '0d')), null,
  'And set it as the gate officer''s photo');
select is(public.people_set_photo('00000000-0000-0000-0000-00000000000c', null), pg_temp.path('aa', '0c'),
  'And remove the teacher''s photo, getting the old file back to delete');
select throws_ok(format($$select public.people_set_photo('00000000-0000-0000-0000-00000000000b', %L)$$, pg_temp.path('aa', '0b')),
  'P0002', null, 'But someone at another school looks like nobody');
select throws_ok(format($$insert into storage.objects (bucket_id, name) values ('staff-photos', %L)$$, pg_temp.path('bb', '0b')),
  '42501', null, 'And another school''s folder is closed');
select is((select count(*)::int from storage.objects where bucket_id = 'staff-photos'), 3, 'The proprietor sees the school''s photo files (two staff, one parent)');
select is((select photo_path from public.school_member where user_id = '00000000-0000-0000-0000-00000000000d'),
  pg_temp.path('aa', '0d'), 'And the photo on the People list');

-- ---------- Before two-step, the proprietor gets nothing ----------
select pg_temp.act_as('00000000-0000-0000-0000-00000000000a', 'aal1');
select throws_ok(format($$select public.people_set_photo('00000000-0000-0000-0000-00000000000d', %L)$$, pg_temp.path('aa', '0d')),
  '42501', null, 'Before the second step, the proprietor can''t change photos');

-- ---------- Another school ----------
select pg_temp.act_as('00000000-0000-0000-0000-00000000000b');
select is((select count(*)::int from storage.objects where bucket_id = 'staff-photos'), 0, 'Another school sees none of these photo files');
select is((select count(*)::int from public.school_member where photo_path is not null), 0, 'Nor anyone''s photo');

-- ---------- The audit log ----------
reset role;
select is(
  (select array_agg(action || ':' || target_name order by id) from public.audit_log
    where school_id = '00000000-0000-0000-0000-0000000000aa' and action like 'staff_photo%'),
  array['staff_photo_added:Tobi Teacher', 'staff_photo_added:Gbenga Gate', 'staff_photo_removed:Tobi Teacher'],
  'Every photo change is logged, with who it was for');
select is((select count(*)::int from public.audit_log where action like 'staff_photo%' and school_id = '00000000-0000-0000-0000-0000000000bb'), 0,
  'Nothing is logged at the other school');

select * from finish();
rollback;
