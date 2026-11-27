-- Step 6 (Stage 10c-6, owner 25 November 2026): staff profiles.
--
-- * The school's own subject list.
-- * Who teaches which subject in which class ("Mathematics: JSS 1A, JSS 1B"), any number,
--   set only by the proprietor or a school admin. Steps 7 and 8 (parent messages, grades) rely on it.
-- * Certificates and qualifications: proprietor and admins only, every view and every opening
--   of a document logged (CLAUDE.md rule 4), deleted when the person has left.
--
-- Every table has school_id and row-level security. Writes go only through the functions below.

-- ---------- Subjects ----------

create table public.subject (
  id          uuid primary key default gen_random_uuid(),
  school_id   uuid not null references platform.schools (id) on delete cascade,
  name        text not null,
  created_at  timestamptz not null default now(),
  unique (school_id, id),
  constraint subject_name_length check (char_length(btrim(name)) between 2 and 40)
);
create unique index subject_name_once on public.subject (school_id, lower(btrim(name)));

alter table public.subject enable row level security;
-- Staff read their school's list; parents, students and visitors see nothing (for now).
create policy subject_read on public.subject for select to authenticated
  using (school_id = public.my_school_id()
         and public.my_role() in ('proprietor', 'school_admin', 'teacher', 'gate_officer'));

-- ---------- Who teaches what ----------

create table public.teaching (
  id          uuid primary key default gen_random_uuid(),
  school_id   uuid not null references platform.schools (id) on delete cascade,
  teacher_id  uuid not null,
  subject_id  uuid not null,
  class_id    uuid not null,
  created_at  timestamptz not null default now(),
  foreign key (school_id, teacher_id) references public.school_member (school_id, user_id) on delete cascade,
  foreign key (school_id, subject_id) references public.subject (school_id, id) on delete cascade,
  foreign key (school_id, class_id) references public.class (school_id, id) on delete cascade,
  unique (teacher_id, subject_id, class_id)
);
create index teaching_by_teacher on public.teaching (teacher_id);
create index teaching_by_class on public.teaching (class_id);

alter table public.teaching enable row level security;
-- The proprietor and admins see all of it; a teacher sees their own.
create policy teaching_read on public.teaching for select to authenticated
  using (school_id = public.my_school_id() and (public.is_school_admin() or teacher_id = auth.uid()));

-- ---------- Certificates and qualifications ----------

create table public.staff_record (
  id           uuid primary key default gen_random_uuid(),
  school_id    uuid not null references platform.schools (id) on delete cascade,
  user_id      uuid not null,
  kind         text not null,
  title        text not null,
  institution  text,
  year         int,
  file_path    text,
  created_at   timestamptz not null default clock_timestamp(),
  foreign key (school_id, user_id) references public.school_member (school_id, user_id) on delete cascade,
  constraint staff_record_kind check (kind in ('degree', 'teaching', 'other')),
  constraint staff_record_title check (char_length(btrim(title)) between 2 and 80),
  constraint staff_record_institution check (institution is null or char_length(btrim(institution)) between 2 and 80),
  constraint staff_record_year check (year is null or year between 1950 and 2100)
);
create index staff_record_by_user on public.staff_record (user_id);

alter table public.staff_record enable row level security;
-- No direct reading for anyone: managers read through staff_records_for(), which logs each view.
create policy staff_record_none on public.staff_record for select to authenticated
  using (school_id = public.my_school_id() and false);

-- ---------- Storage: {school_id}/{user_id}/{random}.{pdf|jpg|png|webp} ----------

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('staff-records', 'staff-records', false, 5242880,
        array['application/pdf', 'image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

-- Only the proprietor and admins put documents in their own school's folder. Nobody reads them
-- directly: the server signs a short link after staff_record_file() has logged the opening.
create policy staff_records_add on storage.objects for insert to authenticated
  with check (bucket_id = 'staff-records'
              and (storage.foldername(name))[1] = public.my_school_id()::text
              and public.is_school_admin());

-- ---------- Helpers ----------

-- A staff member at the actor's school whose profile the actor may change: themselves, or
-- someone whose role they manage (an admin can't change the proprietor's profile).
create function platform.profile_target(p_me public.school_member, p_target uuid) returns public.school_member
language plpgsql stable security definer set search_path = '' as $$
declare
  v_target public.school_member;
begin
  select * into v_target from public.school_member where user_id = p_target and school_id = p_me.school_id;
  if v_target.user_id is null or v_target.role in ('parent', 'student') then
    raise exception 'Staff member not found.' using errcode = 'no_data_found';
  end if;
  if v_target.user_id <> p_me.user_id and not public.can_manage_role(p_me.role, v_target.role) then
    raise exception 'You cannot change this person''s profile.' using errcode = 'insufficient_privilege';
  end if;
  return v_target;
end $$;

create function platform.clean_name(p text) returns text
language sql immutable set search_path = '' as $$
  select regexp_replace(btrim(coalesce(p, '')), '\s+', ' ', 'g')
$$;

-- ---------- Subjects: add, rename, remove, and a starter list ----------

create function public.subject_add(p_name text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_me public.school_member := platform.require_people_manager();
  v_name text := platform.clean_name(p_name);
  v_id uuid;
begin
  if char_length(v_name) not between 2 and 40 then
    raise exception 'Write the subject''s name (2 to 40 letters).' using errcode = 'check_violation';
  end if;
  if exists (select 1 from public.subject where school_id = v_me.school_id and lower(name) = lower(v_name)) then
    raise exception '% is already on the list.', v_name using errcode = 'unique_violation';
  end if;
  insert into public.subject (school_id, name) values (v_me.school_id, v_name) returning id into v_id;
  perform platform.school_log(v_me.school_id, 'subject_added', null, jsonb_build_object('subject', v_name));
  return v_id;
end $$;

create function public.subject_rename(p_subject uuid, p_name text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_me public.school_member := platform.require_people_manager();
  v_name text := platform.clean_name(p_name);
  v_old text;
begin
  select name into v_old from public.subject where id = p_subject and school_id = v_me.school_id;
  if v_old is null then raise exception 'Subject not found.' using errcode = 'no_data_found'; end if;
  if char_length(v_name) not between 2 and 40 then
    raise exception 'Write the subject''s name (2 to 40 letters).' using errcode = 'check_violation';
  end if;
  if v_name = v_old then return; end if;
  if exists (select 1 from public.subject where school_id = v_me.school_id and lower(name) = lower(v_name) and id <> p_subject) then
    raise exception '% is already on the list.', v_name using errcode = 'unique_violation';
  end if;
  update public.subject set name = v_name where id = p_subject;
  perform platform.school_log(v_me.school_id, 'subject_renamed', null, jsonb_build_object('subject', v_name, 'was', v_old));
end $$;

-- Removing a subject also removes who teaches it (the app warns first).
create function public.subject_remove(p_subject uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_me public.school_member := platform.require_people_manager();
  v_name text;
begin
  delete from public.subject where id = p_subject and school_id = v_me.school_id returning name into v_name;
  if v_name is null then raise exception 'Subject not found.' using errcode = 'no_data_found'; end if;
  perform platform.school_log(v_me.school_id, 'subject_removed', null, jsonb_build_object('subject', v_name));
end $$;

-- The usual Nigerian secondary subjects (JSS and SSS), added once; the school edits from there.
create function public.subject_seed_defaults() returns int
language plpgsql security definer set search_path = '' as $$
declare
  v_me public.school_member := platform.require_people_manager();
  v_added int;
begin
  insert into public.subject (school_id, name)
  select v_me.school_id, s.name
  from unnest(array[
    'Mathematics', 'English Language', 'Basic Science', 'Basic Technology', 'Social Studies',
    'Civic Education', 'Christian Religious Studies', 'Islamic Religious Studies', 'Yoruba', 'Igbo', 'Hausa',
    'French', 'Business Studies', 'Computer Studies', 'Cultural and Creative Arts', 'Physical and Health Education',
    'Home Economics', 'Agricultural Science', 'Physics', 'Chemistry', 'Biology', 'Further Mathematics',
    'Economics', 'Government', 'Literature in English', 'Geography', 'Commerce', 'Financial Accounting'
  ]) s(name)
  where not exists (select 1 from public.subject x where x.school_id = v_me.school_id and lower(x.name) = lower(s.name));
  get diagnostics v_added = row_count;
  if v_added > 0 then
    perform platform.school_log(v_me.school_id, 'subjects_started', null, jsonb_build_object('count', v_added));
  end if;
  return v_added;
end $$;

-- ---------- Who teaches what ----------

-- Sets the classes where this person teaches this subject (an empty list removes the subject
-- from them). Only classes of the current school year.
create function public.teaching_set(p_teacher uuid, p_subject uuid, p_classes uuid[]) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_me public.school_member := platform.require_people_manager();
  v_target public.school_member := platform.profile_target(v_me, p_teacher);
  v_subject text;
  v_classes uuid[] := coalesce((select array_agg(distinct c) from unnest(p_classes) c where c is not null), '{}');
  v_before uuid[];
  v_labels text;
begin
  select name into v_subject from public.subject where id = p_subject and school_id = v_me.school_id;
  if v_subject is null then raise exception 'Subject not found.' using errcode = 'no_data_found'; end if;
  if exists (
    select 1 from unnest(v_classes) c
    where not exists (
      select 1 from public.class k join public.academic_year y on y.id = k.academic_year_id
      where k.id = c and k.school_id = v_me.school_id and y.is_current)) then
    raise exception 'Choose classes from this school year.' using errcode = 'check_violation';
  end if;
  select coalesce(array_agg(class_id order by class_id), '{}') into v_before
    from public.teaching where teacher_id = v_target.user_id and subject_id = p_subject;
  if v_before = coalesce((select array_agg(c order by c) from unnest(v_classes) c), '{}') then return; end if;

  delete from public.teaching
   where teacher_id = v_target.user_id and subject_id = p_subject and not class_id = any (v_classes);
  insert into public.teaching (school_id, teacher_id, subject_id, class_id)
  select v_me.school_id, v_target.user_id, p_subject, c from unnest(v_classes) c
  on conflict (teacher_id, subject_id, class_id) do nothing;

  select string_agg(public.class_label(k.level, k.arm), ', ' order by k.level, k.arm) into v_labels
    from public.class k where k.id = any (v_classes);
  perform platform.school_log(v_me.school_id,
    case when cardinality(v_classes) = 0 then 'teaching_removed' else 'teaching_set' end,
    v_target.user_id, jsonb_build_object('subject', v_subject, 'classes', coalesce(v_labels, '')));
end $$;

-- ---------- Certificates and qualifications ----------

create function platform.check_staff_record_path(p_school uuid, p_user uuid, p_path text) returns void
language plpgsql immutable set search_path = '' as $$
begin
  if p_path is not null and p_path !~ ('^' || p_school::text || '/' || p_user::text
                                        || '/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(pdf|jpg|png|webp)$') then
    raise exception 'That document is in the wrong place.' using errcode = 'check_violation';
  end if;
end $$;

create function public.staff_record_add(p_user uuid, p_kind text, p_title text, p_institution text, p_year int, p_path text)
returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_me public.school_member := platform.require_people_manager();
  v_target public.school_member := platform.profile_target(v_me, p_user);
  v_id uuid;
begin
  perform platform.check_staff_record_path(v_me.school_id, v_target.user_id, p_path);
  insert into public.staff_record (school_id, user_id, kind, title, institution, year, file_path)
  values (v_me.school_id, v_target.user_id, p_kind, platform.clean_name(p_title),
          nullif(platform.clean_name(p_institution), ''), p_year, p_path)
  returning id into v_id;
  perform platform.school_log(v_me.school_id, 'staff_record_added', v_target.user_id,
    jsonb_build_object('title', platform.clean_name(p_title)));
  return v_id;
end $$;

-- Reading someone's records is itself recorded (CLAUDE.md rule 4).
create function public.staff_records_for(p_user uuid)
returns table (id uuid, kind text, title text, institution text, year int, has_file boolean, created_at timestamptz)
language plpgsql security definer set search_path = '' as $$
declare
  v_me public.school_member := platform.require_people_manager();
  v_target public.school_member := platform.profile_target(v_me, p_user);
begin
  perform platform.school_log(v_me.school_id, 'staff_records_viewed', v_target.user_id);
  return query
    select r.id, r.kind, r.title, r.institution, r.year, r.file_path is not null, r.created_at
    from public.staff_record r where r.user_id = v_target.user_id
    order by r.year desc nulls last, r.created_at desc;
end $$;

-- Opening a document: logged, then the server makes a short-lived link to the returned path.
create function public.staff_record_file(p_record uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare
  v_me public.school_member := platform.require_people_manager();
  v_r public.staff_record;
begin
  select * into v_r from public.staff_record where id = p_record and school_id = v_me.school_id;
  if v_r.id is null or v_r.file_path is null then raise exception 'Document not found.' using errcode = 'no_data_found'; end if;
  perform platform.profile_target(v_me, v_r.user_id);
  perform platform.school_log(v_me.school_id, 'staff_record_opened', v_r.user_id, jsonb_build_object('title', v_r.title));
  return v_r.file_path;
end $$;

-- Removes one record; returns its document's path, for the server to delete.
create function public.staff_record_remove(p_record uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare
  v_me public.school_member := platform.require_people_manager();
  v_r public.staff_record;
begin
  select * into v_r from public.staff_record where id = p_record and school_id = v_me.school_id;
  if v_r.id is null then raise exception 'Record not found.' using errcode = 'no_data_found'; end if;
  perform platform.profile_target(v_me, v_r.user_id);
  delete from public.staff_record where id = v_r.id;
  perform platform.school_log(v_me.school_id, 'staff_record_removed', v_r.user_id, jsonb_build_object('title', v_r.title));
  return v_r.file_path;
end $$;

-- When someone has left (account switched off): delete all their records. Returns the document
-- paths, for the server to delete.
create function public.staff_records_delete_all(p_user uuid) returns text[]
language plpgsql security definer set search_path = '' as $$
declare
  v_me public.school_member := platform.require_people_manager();
  v_target public.school_member := platform.profile_target(v_me, p_user);
  v_paths text[];
  v_count int;
begin
  if v_target.status <> 'disabled' then
    raise exception 'Switch their account off first: records are deleted when someone has left.'
      using errcode = 'check_violation';
  end if;
  with gone as (delete from public.staff_record where user_id = v_target.user_id returning file_path)
  select coalesce(array_agg(file_path) filter (where file_path is not null), '{}'), count(*) into v_paths, v_count from gone;
  if v_count > 0 then
    perform platform.school_log(v_me.school_id, 'staff_records_deleted', v_target.user_id, jsonb_build_object('count', v_count));
  end if;
  return v_paths;
end $$;

-- How many records each person has (no titles; nothing logged), for the profile and the
-- "Needs attention" reminder about people who have left.
create function public.staff_record_counts()
returns table (user_id uuid, records int, disabled boolean)
language sql stable security definer set search_path = '' as $$
  select r.user_id, count(*)::int, bool_or(m.status = 'disabled')
  from public.staff_record r join public.school_member m on m.user_id = r.user_id
  where r.school_id = public.my_school_id() and public.is_school_admin()
  group by r.user_id
$$;

-- ---------- Rights (written out, as in 20261124090000_explicit_grants.sql) ----------

revoke all on public.subject, public.teaching, public.staff_record from anon;
revoke insert, update, delete, truncate, references, trigger on public.subject, public.teaching, public.staff_record from authenticated;
grant select on public.subject, public.teaching, public.staff_record to authenticated;
grant all on public.subject, public.teaching, public.staff_record to service_role;

revoke all on function platform.profile_target(public.school_member, uuid) from public, anon, authenticated;
revoke all on function platform.clean_name(text) from public, anon, authenticated;
revoke all on function platform.check_staff_record_path(uuid, uuid, text) from public, anon, authenticated;

revoke all on function public.subject_add(text) from public, anon, authenticated, service_role;
revoke all on function public.subject_rename(uuid, text) from public, anon, authenticated, service_role;
revoke all on function public.subject_remove(uuid) from public, anon, authenticated, service_role;
revoke all on function public.subject_seed_defaults() from public, anon, authenticated, service_role;
revoke all on function public.teaching_set(uuid, uuid, uuid[]) from public, anon, authenticated, service_role;
revoke all on function public.staff_record_add(uuid, text, text, text, int, text) from public, anon, authenticated, service_role;
revoke all on function public.staff_records_for(uuid) from public, anon, authenticated, service_role;
revoke all on function public.staff_record_file(uuid) from public, anon, authenticated, service_role;
revoke all on function public.staff_record_remove(uuid) from public, anon, authenticated, service_role;
revoke all on function public.staff_records_delete_all(uuid) from public, anon, authenticated, service_role;
revoke all on function public.staff_record_counts() from public, anon, authenticated, service_role;

grant execute on function public.subject_add(text) to authenticated, service_role;
grant execute on function public.subject_rename(uuid, text) to authenticated, service_role;
grant execute on function public.subject_remove(uuid) to authenticated, service_role;
grant execute on function public.subject_seed_defaults() to authenticated, service_role;
grant execute on function public.teaching_set(uuid, uuid, uuid[]) to authenticated, service_role;
grant execute on function public.staff_record_add(uuid, text, text, text, int, text) to authenticated, service_role;
grant execute on function public.staff_records_for(uuid) to authenticated, service_role;
grant execute on function public.staff_record_file(uuid) to authenticated, service_role;
grant execute on function public.staff_record_remove(uuid) to authenticated, service_role;
grant execute on function public.staff_records_delete_all(uuid) to authenticated, service_role;
grant execute on function public.staff_record_counts() to authenticated, service_role;
