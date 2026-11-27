-- Step 9 (Stage 10c-9, owner 25 and 27 November 2026): photos by parents.
--
-- * A parent adds their own profile photo and a banner picture for their home (only they see the
--   banner). Stored in the private staff-photos folders, which now allow parents for themselves.
-- * A parent sends a photo of their own child, with consent. The school (proprietor or an admin)
--   approves it, and only then does it become the child's photo (records and ID cards), or turns
--   it down with a reason the parent sees. Every step is logged (CLAUDE.md rule 4, NDPA 2023).

-- ---------- The parent's own photo and banner ----------

alter table public.school_member add column banner_path text;

-- Your own folder (staff and, now, parents), or any folder at your school for the proprietor and admins.
create or replace function public.may_use_staff_photo_folder(p_name text) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(
    (storage.foldername(p_name))[1] = public.my_school_id()::text
    and (
      public.is_school_admin()
      or ((storage.foldername(p_name))[2] = auth.uid()::text
          and public.my_role() in ('proprietor', 'school_admin', 'teacher', 'gate_officer', 'parent'))
    ),
    false)
$$;

-- Your own photo: staff (step 10c-3) and now parents. Null removes it. Returns the old photo.
create or replace function public.member_set_photo(p_path text) returns text
language plpgsql security definer set search_path = '' as $$
declare
  v_me public.school_member := public.my_membership();
begin
  if v_me.user_id is null or v_me.role not in ('proprietor', 'school_admin', 'teacher', 'gate_officer', 'parent') then
    raise exception 'Only staff and parents can add a photo here.' using errcode = 'insufficient_privilege';
  end if;
  perform platform.check_staff_photo_path(v_me.school_id, v_me.user_id, p_path);
  update public.school_member set photo_path = p_path, updated_at = now() where user_id = v_me.user_id;
  perform platform.school_log(v_me.school_id,
    case when p_path is null then 'staff_photo_removed'
         when v_me.photo_path is null then 'staff_photo_added'
         else 'staff_photo_changed' end,
    v_me.user_id);
  return v_me.photo_path;
end $$;

-- A parent's banner picture for their own home. Null removes it. Returns the old one, for deleting.
create function public.member_set_banner(p_path text) returns text
language plpgsql security definer set search_path = '' as $$
declare
  v_me public.school_member := public.my_membership();
begin
  if v_me.user_id is null or v_me.role <> 'parent' then
    raise exception 'Only parents can add a banner.' using errcode = 'insufficient_privilege';
  end if;
  perform platform.check_staff_photo_path(v_me.school_id, v_me.user_id, p_path);
  update public.school_member set banner_path = p_path, updated_at = now() where user_id = v_me.user_id;
  return v_me.banner_path;
end $$;

-- ---------- Photos of children, sent by their parents ----------

create table public.photo_request (
  id            uuid primary key default gen_random_uuid(),
  school_id     uuid not null references platform.schools (id) on delete cascade,
  student_id    uuid not null,
  guardian_id   uuid not null,
  requested_by  uuid not null references auth.users (id),
  path          text not null,
  consent_at    timestamptz not null default clock_timestamp(),
  status        text not null default 'waiting',
  reason        text,
  decided_by    uuid references auth.users (id),
  decided_at    timestamptz,
  created_at    timestamptz not null default clock_timestamp(),
  foreign key (school_id, student_id) references public.student (school_id, id) on delete cascade,
  foreign key (school_id, guardian_id) references public.guardian (school_id, id) on delete cascade,
  constraint photo_request_status check (status in ('waiting', 'approved', 'rejected')),
  constraint photo_request_reason check (reason is null or char_length(reason) between 2 and 120)
);
-- One photo waiting per child at a time.
create unique index photo_request_one_waiting on public.photo_request (student_id) where status = 'waiting';
create index photo_request_by_school on public.photo_request (school_id, status, created_at);

alter table public.photo_request enable row level security;
-- The child's parents see their requests; the proprietor and admins see all; nobody else.
create policy photo_request_read on public.photo_request for select to authenticated
  using (school_id = public.my_school_id()
         and (public.is_school_admin() or student_id = any (public.my_family_student_ids()) and public.my_role() = 'parent'));

-- Parents upload a child's photo to {school}/requests/{student}/{random}, only for their own child.
create policy student_photos_family_add on storage.objects for insert to authenticated
  with check (bucket_id = 'student-photos'
    and (storage.foldername(name))[1] = public.my_school_id()::text
    and (storage.foldername(name))[2] = 'requests'
    and public.my_role() = 'parent'
    and (storage.foldername(name))[3] = any (select x::text from unnest(public.my_family_student_ids()) x));

create function platform.check_request_path(p_school uuid, p_student uuid, p_path text) returns void
language plpgsql immutable set search_path = '' as $$
begin
  if p_path !~ ('^' || p_school::text || '/requests/' || p_student::text
                || '/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(webp|jpg|png)$') then
    raise exception 'That photo is in the wrong place.' using errcode = 'check_violation';
  end if;
end $$;

-- A parent sends their child's photo, agreeing the school may use it. A new photo replaces one
-- still waiting; the replaced file's path is returned for the server to delete.
create function public.photo_request_add(p_student uuid, p_path text, p_consent boolean) returns text
language plpgsql security definer set search_path = '' as $$
declare
  v_me public.school_member := public.my_membership();
  v_old text;
  v_name text;
begin
  if v_me.user_id is null or v_me.role <> 'parent' or not (p_student = any (public.my_family_student_ids())) then
    raise exception 'You can only send photos of your own children.' using errcode = 'insufficient_privilege';
  end if;
  if not coalesce(p_consent, false) then
    raise exception 'Tick the box to agree the school may use this photo.' using errcode = 'check_violation';
  end if;
  perform platform.check_request_path(v_me.school_id, p_student, p_path);
  delete from public.photo_request where student_id = p_student and status = 'waiting' returning path into v_old;
  insert into public.photo_request (school_id, student_id, guardian_id, requested_by, path)
  values (v_me.school_id, p_student, v_me.guardian_id, v_me.user_id, p_path);
  select full_name into v_name from public.student where id = p_student;
  perform platform.record_log(v_me.school_id, 'photo_requested', v_name, '{}');
  return v_old;
end $$;

-- The school decides. Approve: it becomes the child's photo (the old one's path is returned for
-- deleting). Not suitable: the reason is kept for the parent; the photo's path is returned for deleting.
create function public.photo_request_decide(p_request uuid, p_approve boolean, p_reason text) returns text
language plpgsql security definer set search_path = '' as $$
declare
  v_me public.school_member := platform.require_people_manager();
  v_r public.photo_request;
  v_old text;
  v_name text;
  v_reason text := nullif(btrim(coalesce(p_reason, '')), '');
begin
  select * into v_r from public.photo_request where id = p_request and school_id = v_me.school_id for update;
  if v_r.id is null or v_r.status <> 'waiting' then
    raise exception 'That photo has already been dealt with.' using errcode = 'no_data_found';
  end if;
  select full_name, photo_path into v_name, v_old from public.student where id = v_r.student_id;
  if p_approve then
    update public.student set photo_path = v_r.path where id = v_r.student_id;
    update public.photo_request set status = 'approved', decided_by = v_me.user_id, decided_at = clock_timestamp() where id = v_r.id;
    perform platform.record_log(v_me.school_id, 'photo_approved', v_name, '{}');
    return v_old;
  end if;
  if v_reason is null or char_length(v_reason) < 2 then
    raise exception 'Say briefly why, for example "Face not clear".' using errcode = 'check_violation';
  end if;
  update public.photo_request set status = 'rejected', reason = left(v_reason, 120), decided_by = v_me.user_id,
         decided_at = clock_timestamp() where id = v_r.id;
  perform platform.record_log(v_me.school_id, 'photo_rejected', v_name, jsonb_build_object('reason', left(v_reason, 120)));
  return v_r.path;
end $$;

-- The office's list of photos waiting, with each child's current photo to compare.
create function public.photo_requests_waiting()
returns table (id uuid, student_id uuid, student_name text, class_label text, path text, current_path text,
               parent_name text, created_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select r.id, s.id, s.full_name, public.class_label(c.level, c.arm), r.path, s.photo_path, g.full_name, r.created_at
  from public.photo_request r
  join public.student s on s.id = r.student_id
  left join public.class c on c.id = s.class_id
  join public.guardian g on g.id = r.guardian_id
  where r.school_id = (platform.require_people_manager()).school_id and r.status = 'waiting'
  order by r.created_at
$$;

-- ---------- Rights (written out, as in 20261124090000_explicit_grants.sql) ----------

revoke all on public.photo_request from anon;
revoke insert, update, delete, truncate, references, trigger on public.photo_request from authenticated;
grant select on public.photo_request to authenticated;
grant all on public.photo_request to service_role;

revoke all on function platform.check_request_path(uuid, uuid, text) from public, anon, authenticated;
revoke all on function public.member_set_banner(text) from public, anon, authenticated, service_role;
revoke all on function public.photo_request_add(uuid, text, boolean) from public, anon, authenticated, service_role;
revoke all on function public.photo_request_decide(uuid, boolean, text) from public, anon, authenticated, service_role;
revoke all on function public.photo_requests_waiting() from public, anon, authenticated, service_role;
grant execute on function public.member_set_banner(text) to authenticated, service_role;
grant execute on function public.photo_request_add(uuid, text, boolean) to authenticated, service_role;
grant execute on function public.photo_request_decide(uuid, boolean, text) to authenticated, service_role;
grant execute on function public.photo_requests_waiting() to authenticated, service_role;
