-- Stage 3: each school's public website and its editor.
--
-- Website tables hold ONLY what the school chooses to publish: no student, guardian
-- or attendance data is connected to them (DECISIONS v1.2 item 7, CLAUDE.md rule 4).
-- Visitors may read published content of active schools. Only the proprietor and
-- school admins of THAT school may change it, and every change is audit-logged.
--
-- Tables visitors may read are marked with the comment 'wardwise:public-read', so the
-- separation matrix checks them for changes, deletes and moves, but not for reading.

-- Is this school active? (For visitors' access rules; reveals nothing else.)
create function public.school_is_active(p_school_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from platform.schools where id = p_school_id and status = 'active')
$$;
revoke all on function public.school_is_active(uuid) from public;
grant execute on function public.school_is_active(uuid) to anon, authenticated;

-- ---------- School details shown on the website ----------

create table public.website_settings (
  school_id      uuid primary key references platform.schools (id),
  motto          text,
  welcome        text,                       -- a short paragraph under the motto
  address        text,
  phone          text,                       -- +234XXXXXXXXXX
  whatsapp       text,                       -- +234XXXXXXXXXX
  email          text,
  office_hours   text,
  facebook_url   text,
  instagram_url  text,
  -- Homepage sections (the Version 4 design). Each is a short list the school edits;
  -- the app checks every field, and the database caps the list lengths.
  prints         jsonb not null default '[]',  -- hero photo prints: {path, caption}
  day            jsonb not null default '[]',  -- "A day at ...": {time, label, title, text, path}
  houses         jsonb not null default '[]',  -- {name, value, colour, points}
  life           jsonb not null default '[]',  -- "Life at ..." tabs: {tab, title, text, facts[], path}
  quotes         jsonb not null default '[]',  -- parents' words: {text, who}
  updated_at     timestamptz not null default now(),
  updated_by     uuid references auth.users (id),

  constraint website_motto_length      check (length(motto) <= 120),
  constraint website_welcome_length    check (length(welcome) <= 400),
  constraint website_prints_list       check (jsonb_typeof(prints) = 'array' and jsonb_array_length(prints) <= 4),
  constraint website_day_list          check (jsonb_typeof(day) = 'array' and jsonb_array_length(day) <= 6),
  constraint website_houses_list       check (jsonb_typeof(houses) = 'array' and jsonb_array_length(houses) <= 4),
  constraint website_life_list         check (jsonb_typeof(life) = 'array' and jsonb_array_length(life) <= 4),
  constraint website_quotes_list       check (jsonb_typeof(quotes) = 'array' and jsonb_array_length(quotes) <= 6),
  constraint website_address_length    check (length(address) <= 300),
  constraint website_phone_format      check (phone ~ '^\+234[0-9]{10}$'),
  constraint website_whatsapp_format   check (whatsapp ~ '^\+234[0-9]{10}$'),
  constraint website_email_format      check (email ~ '^[^\s@]+@[^\s@]+\.[^\s@]+$'),
  constraint website_hours_length      check (length(office_hours) <= 200),
  constraint website_facebook_url      check (facebook_url ~ '^https://'),
  constraint website_instagram_url     check (instagram_url ~ '^https://')
);
comment on table public.website_settings is 'wardwise:public-read';

-- ---------- About and Admissions pages ----------

create table public.website_page (
  school_id   uuid not null references platform.schools (id),
  page        text not null,
  body        text not null default '',
  updated_at  timestamptz not null default now(),
  updated_by  uuid references auth.users (id),
  primary key (school_id, page),
  constraint website_page_kind   check (page in ('about', 'admissions')),
  constraint website_page_length check (length(body) <= 20000)
);
comment on table public.website_page is 'wardwise:public-read';

-- ---------- News and events ----------

create table public.news_post (
  id             uuid primary key default gen_random_uuid(),
  school_id      uuid not null references platform.schools (id),
  title          text not null,
  body           text not null default '',
  event_date     date,                       -- for events; null for plain news
  image_path     text,
  image_alt      text,
  status         text not null default 'draft',
  published_at   timestamptz,
  created_at     timestamptz not null default now(),
  created_by     uuid references auth.users (id),
  updated_at     timestamptz not null default now(),

  constraint news_post_school_id   unique (school_id, id),
  constraint news_title_length     check (length(btrim(title)) between 3 and 140),
  constraint news_body_length      check (length(body) <= 20000),
  constraint news_status           check (status in ('draft', 'published')),
  constraint news_published_at     check ((status = 'published') = (published_at is not null)),
  constraint news_image_alt        check (image_path is null or (image_alt is not null and length(btrim(image_alt)) between 3 and 200))
);
create index news_post_by_school on public.news_post (school_id, status, published_at desc);
comment on table public.news_post is 'wardwise:public-read';

-- ---------- Gallery ----------

create table public.gallery_photo (
  id            uuid primary key default gen_random_uuid(),
  school_id     uuid not null references platform.schools (id),
  image_path    text not null,
  caption       text not null,
  sort_order    int not null default 0,
  created_at    timestamptz not null default now(),
  created_by    uuid references auth.users (id),

  constraint gallery_photo_school_id unique (school_id, id),
  constraint gallery_caption_length  check (length(btrim(caption)) between 3 and 200)
);
create index gallery_photo_by_school on public.gallery_photo (school_id, sort_order, created_at);
comment on table public.gallery_photo is 'wardwise:public-read';

-- ---------- Access rules ----------

alter table public.website_settings enable row level security;
alter table public.website_page     enable row level security;
alter table public.news_post        enable row level security;
alter table public.gallery_photo    enable row level security;

-- Visitors: published content of active schools only.
create policy website_settings_public_read on public.website_settings for select to anon, authenticated
  using (public.school_is_active(school_id));
create policy website_page_public_read on public.website_page for select to anon, authenticated
  using (public.school_is_active(school_id));
create policy news_public_read on public.news_post for select to anon, authenticated
  using (status = 'published' and public.school_is_active(school_id));
create policy gallery_public_read on public.gallery_photo for select to anon, authenticated
  using (public.school_is_active(school_id));

-- The school's proprietor and admins: everything of their own school, drafts included.
create policy website_settings_admin on public.website_settings for all to authenticated
  using (school_id = public.my_school_id() and public.is_school_admin())
  with check (school_id = public.my_school_id() and public.is_school_admin());
create policy website_page_admin on public.website_page for all to authenticated
  using (school_id = public.my_school_id() and public.is_school_admin())
  with check (school_id = public.my_school_id() and public.is_school_admin());
create policy news_admin on public.news_post for all to authenticated
  using (school_id = public.my_school_id() and public.is_school_admin())
  with check (school_id = public.my_school_id() and public.is_school_admin());
create policy gallery_admin on public.gallery_photo for all to authenticated
  using (school_id = public.my_school_id() and public.is_school_admin())
  with check (school_id = public.my_school_id() and public.is_school_admin());

revoke insert, update, delete, truncate on
  public.website_settings, public.website_page, public.news_post, public.gallery_photo from anon;
revoke truncate on
  public.website_settings, public.website_page, public.news_post, public.gallery_photo from authenticated;

-- ---------- Every website change goes in the school's audit log ----------

create function platform.log_website_change() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_row  jsonb := to_jsonb(coalesce(new, old));
  v_school uuid := (v_row ->> 'school_id')::uuid;
  v_action text;
  v_details jsonb := '{}';
begin
  if tg_table_name = 'website_settings' then
    v_action := 'website_details_updated';
  elsif tg_table_name = 'website_page' then
    v_action := 'website_page_updated';
    v_details := jsonb_build_object('page', v_row ->> 'page');
  elsif tg_table_name = 'news_post' then
    v_details := jsonb_build_object('title', v_row ->> 'title');
    v_action := case
      when tg_op = 'INSERT' then 'news_created'
      when tg_op = 'DELETE' then 'news_deleted'
      when old.status = 'draft' and new.status = 'published' then 'news_published'
      when old.status = 'published' and new.status = 'draft' then 'news_unpublished'
      else 'news_updated' end;
  elsif tg_table_name = 'gallery_photo' then
    if tg_op = 'UPDATE' then return null; end if;  -- reordering is not worth a log line
    v_action := case tg_op when 'INSERT' then 'gallery_photo_added' else 'gallery_photo_removed' end;
    v_details := jsonb_build_object('caption', v_row ->> 'caption');
  end if;
  perform platform.school_log(v_school, v_action, null, v_details);
  return null;
end $$;

create trigger website_settings_logged after insert or update on public.website_settings
  for each row execute function platform.log_website_change();
create trigger website_page_logged after insert or update on public.website_page
  for each row execute function platform.log_website_change();
create trigger news_post_logged after insert or update or delete on public.news_post
  for each row execute function platform.log_website_change();
create trigger gallery_photo_logged after insert or update or delete on public.gallery_photo
  for each row execute function platform.log_website_change();

revoke all on function platform.log_website_change() from public, anon, authenticated;

-- ---------- The school's logo (kept with the school, so every page can show it) ----------

create function public.website_set_logo(p_logo_path text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_school uuid := public.my_school_id();
begin
  if v_school is null or not public.is_school_admin() then
    raise exception 'Only the proprietor or a school admin can do this.' using errcode = 'insufficient_privilege';
  end if;
  -- The file must be in this school's own folder.
  if p_logo_path is not null and split_part(p_logo_path, '/', 1) <> v_school::text then
    raise exception 'That file belongs to another school.' using errcode = 'insufficient_privilege';
  end if;
  update platform.schools set logo_path = p_logo_path, updated_at = now() where id = v_school;
  perform platform.school_log(v_school, case when p_logo_path is null then 'logo_removed' else 'logo_updated' end);
end $$;
revoke all on function public.website_set_logo(text) from public, anon;
grant execute on function public.website_set_logo(text) to authenticated;

-- ---------- Photo storage: one folder per school ----------

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('school-website', 'school-website', true, 3145728, array['image/webp', 'image/jpeg', 'image/png']);

-- Files live at <school id>/<kind>/<random name>. Only the school's own proprietor and
-- admins may add, replace or remove files in its folder. Anyone may view them, because
-- they are on the public website.
create policy school_website_files_add on storage.objects for insert to authenticated
  with check (bucket_id = 'school-website'
    and (storage.foldername(name))[1] = public.my_school_id()::text and public.is_school_admin());
create policy school_website_files_change on storage.objects for update to authenticated
  using (bucket_id = 'school-website'
    and (storage.foldername(name))[1] = public.my_school_id()::text and public.is_school_admin())
  with check (bucket_id = 'school-website'
    and (storage.foldername(name))[1] = public.my_school_id()::text and public.is_school_admin());
create policy school_website_files_remove on storage.objects for delete to authenticated
  using (bucket_id = 'school-website'
    and (storage.foldername(name))[1] = public.my_school_id()::text and public.is_school_admin());
create policy school_website_files_list on storage.objects for select to authenticated
  using (bucket_id = 'school-website'
    and (storage.foldername(name))[1] = public.my_school_id()::text and public.is_school_admin());

-- ---------- Public school details now include the school's id ----------
-- (The website pages look up their content by it. An id reveals nothing private.)
drop function public.school_public(text);
create function public.school_public(p_subdomain text)
returns table (id uuid, name text, short_name text, subdomain text, brand_color text, tint_color text, logo_path text)
language sql stable security definer set search_path = '' as $$
  select s.id, s.name, s.short_name, s.subdomain, s.brand_color, s.tint_color, s.logo_path
  from platform.schools s
  where s.subdomain = lower(btrim(p_subdomain))
    and s.status = 'active'
$$;
revoke all on function public.school_public(text) from public;
grant execute on function public.school_public(text) to anon, authenticated;

-- ---------- Photo uploads: the school confirms it may publish each photo ----------
-- Photos of students are children's personal data (NDPA). Before a photo is stored,
-- the admin confirms parents have given permission or no student can be identified;
-- that confirmation is recorded in the school's audit log against the file.
create function public.website_note_upload(p_path text, p_permission_confirmed boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_school uuid := public.my_school_id();
begin
  if v_school is null or not public.is_school_admin() then
    raise exception 'Only the proprietor or a school admin can do this.' using errcode = 'insufficient_privilege';
  end if;
  if split_part(p_path, '/', 1) <> v_school::text then
    raise exception 'That file belongs to another school.' using errcode = 'insufficient_privilege';
  end if;
  if not coalesce(p_permission_confirmed, false) then
    raise exception 'Confirm you have permission to publish this photo.' using errcode = 'check_violation';
  end if;
  perform platform.school_log(v_school, 'photo_uploaded', null,
    jsonb_build_object('file', p_path, 'permission_confirmed', true));
end $$;
revoke all on function public.website_note_upload(text, boolean) from public, anon;
grant execute on function public.website_note_upload(text, boolean) to authenticated;
