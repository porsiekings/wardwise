-- Stage 3: the public website. Visitors see only published content of active schools;
-- only the school's own proprietor and admins can change it; photos stay in the
-- school's own folder; every change is in the audit log.
begin;

create extension if not exists pgtap with schema extensions;

select plan(25);

insert into platform.schools (id, name, short_name, subdomain, brand_color, tint_color, status) values
  ('00000000-0000-0000-0000-0000000000aa', 'Web School A', 'Web A', 'web-a', '#065F46', '#ECFDF5', 'active'),
  ('00000000-0000-0000-0000-0000000000bb', 'Web School B', 'Web B', 'web-b', '#0A3D8F', '#EAF1FC', 'active'),
  ('00000000-0000-0000-0000-0000000000cc', 'Web School C', 'Web C', 'web-c', '#0A3D8F', '#EAF1FC', 'disabled');

insert into auth.users (id, email, aud, role, created_at) values
  ('00000000-0000-0000-0000-00000000000a', 'admin-a@web.test', 'authenticated', 'authenticated', now()),
  ('00000000-0000-0000-0000-00000000000b', 'teacher-a@web.test', 'authenticated', 'authenticated', now()),
  ('00000000-0000-0000-0000-00000000000c', 'admin-b@web.test', 'authenticated', 'authenticated', now());

insert into public.school_member (school_id, user_id, full_name, email, role, must_change_password) values
  ('00000000-0000-0000-0000-0000000000aa', '00000000-0000-0000-0000-00000000000a', 'Ada Admin', 'admin-a@web.test', 'school_admin', false),
  ('00000000-0000-0000-0000-0000000000aa', '00000000-0000-0000-0000-00000000000b', 'Tobi Teacher', 'teacher-a@web.test', 'teacher', false),
  ('00000000-0000-0000-0000-0000000000bb', '00000000-0000-0000-0000-00000000000c', 'Bola Admin', 'admin-b@web.test', 'school_admin', false);

-- Content: school A has a published post and a draft; school C (disabled) has a published post.
insert into public.news_post (id, school_id, title, status, published_at) values
  ('00000000-0000-0000-0000-000000000a01', '00000000-0000-0000-0000-0000000000aa', 'A published', 'published', now()),
  ('00000000-0000-0000-0000-000000000a02', '00000000-0000-0000-0000-0000000000aa', 'A draft', 'draft', null),
  ('00000000-0000-0000-0000-000000000c01', '00000000-0000-0000-0000-0000000000cc', 'C published', 'published', now());
insert into public.website_settings (school_id, motto) values
  ('00000000-0000-0000-0000-0000000000aa', 'Knowledge and character'),
  ('00000000-0000-0000-0000-0000000000cc', 'Hidden school');

create function pg_temp.act_as(p_user uuid) returns void language plpgsql as $$
begin
  execute 'reset role';
  if p_user is null then
    perform set_config('request.jwt.claims', '{"role":"anon"}', true);
    execute 'set local role anon';
  else
    perform set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated', 'aal', 'aal2')::text, true);
    execute 'set local role authenticated';
  end if;
end $$;
grant execute on function pg_temp.act_as(uuid) to anon, authenticated;

-- ---------- Visitors ----------
select pg_temp.act_as(null);
select is((select array_agg(title order by title) from public.news_post
            where school_id in ('00000000-0000-0000-0000-0000000000aa', '00000000-0000-0000-0000-0000000000cc')),
  array['A published'],
  'Visitors see published news of active schools only: no drafts, nothing from a disabled school');
select is((select array_agg(motto) from public.website_settings
            where school_id in ('00000000-0000-0000-0000-0000000000aa', '00000000-0000-0000-0000-0000000000cc')),
  array['Knowledge and character'],
  'A disabled school''s website shows nothing');
select throws_ok($$insert into public.news_post (school_id, title) values ('00000000-0000-0000-0000-0000000000aa', 'Spam')$$,
  '42501', null, 'Visitors cannot add news');

-- ---------- A teacher at school A ----------
select pg_temp.act_as('00000000-0000-0000-0000-00000000000b');
select is((select count(*)::int from public.news_post where status = 'draft'), 0, 'Teachers do not see drafts');
select throws_ok($$insert into public.website_page (school_id, page, body) values ('00000000-0000-0000-0000-0000000000aa', 'about', 'x')$$,
  '42501', null, 'Teachers cannot edit the website');
select throws_ok($$select public.website_set_logo('00000000-0000-0000-0000-0000000000aa/logo/x.webp')$$,
  '42501', null, 'Teachers cannot change the logo');

-- ---------- School B's admin ----------
select pg_temp.act_as('00000000-0000-0000-0000-00000000000c');
select is((select count(*)::int from public.news_post where title = 'A draft'), 0, 'Another school''s admin never sees our drafts');
select throws_ok($$insert into public.website_settings (school_id, motto) values ('00000000-0000-0000-0000-0000000000aa', 'Hijacked')$$,
  '42501', null, 'Another school''s admin cannot write our website');
update public.news_post set title = 'Hijacked' where id = '00000000-0000-0000-0000-000000000a01';
select is((select title from public.news_post where id = '00000000-0000-0000-0000-000000000a01'), 'A published',
  'Another school''s admin cannot change our published news');

-- ---------- School A's admin ----------
select pg_temp.act_as('00000000-0000-0000-0000-00000000000a');
select is((select count(*)::int from public.news_post where school_id = '00000000-0000-0000-0000-0000000000aa'), 2,
  'Our own admin sees our drafts too');
select lives_ok($$update public.website_settings set motto = 'Light and learning', updated_by = auth.uid()
  where school_id = '00000000-0000-0000-0000-0000000000aa'$$, 'Our admin can change the motto');
select lives_ok($$update public.news_post set status = 'published', published_at = now()
  where id = '00000000-0000-0000-0000-000000000a02'$$, 'Our admin can publish a draft');
select throws_ok($$update public.news_post set status = 'published', published_at = null
  where id = '00000000-0000-0000-0000-000000000a01'$$, '23514', null,
  'A post cannot be "published" without a publish time');
select lives_ok($$insert into public.gallery_photo (school_id, image_path, caption)
  values ('00000000-0000-0000-0000-0000000000aa', '00000000-0000-0000-0000-0000000000aa/gallery/p.webp', 'Sports day')$$,
  'Our admin can add a gallery photo');
select throws_ok($$insert into public.news_post (school_id, title, image_path) values
  ('00000000-0000-0000-0000-0000000000aa', 'No description', '00000000-0000-0000-0000-0000000000aa/news/x.webp')$$,
  '23514', null, 'A news photo needs a description for screen readers');

-- Logo: only from our own folder.
select throws_ok($$select public.website_set_logo('00000000-0000-0000-0000-0000000000bb/logo/x.webp')$$,
  '42501', 'That file belongs to another school.', 'A logo cannot point at another school''s file');
select lives_ok($$select public.website_set_logo('00000000-0000-0000-0000-0000000000aa/logo/x.webp')$$,
  'Our admin can set our logo');

-- Photo permission: recorded against the file, and required.
select throws_ok($$select public.website_note_upload('00000000-0000-0000-0000-0000000000aa/gallery/p.webp', false)$$,
  '23514', 'Confirm you have permission to publish this photo.', 'A photo cannot be saved without confirming permission');
select throws_ok($$select public.website_note_upload('00000000-0000-0000-0000-0000000000bb/gallery/p.webp', true)$$,
  '42501', 'That file belongs to another school.', 'A photo in another school''s folder is refused');
select lives_ok($$select public.website_note_upload('00000000-0000-0000-0000-0000000000aa/gallery/p.webp', true)$$,
  'Our admin confirms permission for a photo, and it is logged');

-- ---------- Photo storage ----------
select lives_ok($$insert into storage.objects (bucket_id, name) values
  ('school-website', '00000000-0000-0000-0000-0000000000aa/gallery/ok.webp')$$,
  'Our admin can store a photo in our own folder');
select throws_ok($$insert into storage.objects (bucket_id, name) values
  ('school-website', '00000000-0000-0000-0000-0000000000bb/gallery/sneaky.webp')$$,
  '42501', null, 'Our admin cannot store a photo in another school''s folder');

select pg_temp.act_as('00000000-0000-0000-0000-00000000000b');
select throws_ok($$insert into storage.objects (bucket_id, name) values
  ('school-website', '00000000-0000-0000-0000-0000000000aa/gallery/teacher.webp')$$,
  '42501', null, 'A teacher cannot store website photos');

-- ---------- The audit log ----------
reset role;
select is(
  (select array_agg(distinct action order by action) from public.audit_log
   where school_id = '00000000-0000-0000-0000-0000000000aa'
     and action in ('website_details_updated', 'news_published', 'gallery_photo_added', 'logo_updated', 'photo_uploaded')),
  array['gallery_photo_added', 'logo_updated', 'news_published', 'photo_uploaded', 'website_details_updated'],
  'Every website change is in the school''s audit log');
select is((select logo_path from platform.schools where id = '00000000-0000-0000-0000-0000000000aa'),
  '00000000-0000-0000-0000-0000000000aa/logo/x.webp', 'The logo is saved with the school, so every page can show it');

select * from finish();
rollback;
