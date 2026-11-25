-- Stage 10c-3 (owner, 24 November 2026): each staff member adds their own photo at first
-- sign-in (or later); the proprietor and school admins can change or remove it.
--
-- Photos are private to the school, like student photos: a private storage folder per school
-- and per person, readable only by that person and the school's proprietor and admins.
-- Parents and students are not asked for a photo. Every change is in the school's audit log.

alter table public.school_member add column photo_path text;

-- ---------- Storage: {school_id}/{user_id}/{random}.{webp|jpg|png} ----------

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('staff-photos', 'staff-photos', false, 1048576, array['image/webp', 'image/jpeg', 'image/png'])
on conflict (id) do nothing;

-- Your own folder (staff only), or any folder at your school if you are the proprietor or an admin.
create function public.may_use_staff_photo_folder(p_name text) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(
    (storage.foldername(p_name))[1] = public.my_school_id()::text
    and (
      public.is_school_admin()
      or ((storage.foldername(p_name))[2] = auth.uid()::text
          and public.my_role() in ('proprietor', 'school_admin', 'teacher', 'gate_officer'))
    ),
    false)
$$;
revoke all on function public.may_use_staff_photo_folder(text) from public, anon;
grant execute on function public.may_use_staff_photo_folder(text) to authenticated;

create policy staff_photos_add on storage.objects for insert to authenticated
  with check (bucket_id = 'staff-photos' and public.may_use_staff_photo_folder(name));
create policy staff_photos_change on storage.objects for update to authenticated
  using (bucket_id = 'staff-photos' and public.may_use_staff_photo_folder(name))
  with check (bucket_id = 'staff-photos' and public.may_use_staff_photo_folder(name));
create policy staff_photos_remove on storage.objects for delete to authenticated
  using (bucket_id = 'staff-photos' and public.may_use_staff_photo_folder(name));
create policy staff_photos_list on storage.objects for select to authenticated
  using (bucket_id = 'staff-photos' and public.may_use_staff_photo_folder(name));

-- ---------- Setting the photo (only through these functions) ----------

-- The photo must sit in this person's own folder at their own school, under a random name.
create function platform.check_staff_photo_path(p_school uuid, p_user uuid, p_path text) returns void
language plpgsql immutable set search_path = '' as $$
begin
  if p_path is not null and p_path !~ ('^' || p_school::text || '/' || p_user::text
                                        || '/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(webp|jpg|png)$') then
    raise exception 'That photo is in the wrong place.' using errcode = 'check_violation';
  end if;
end $$;

-- Your own photo (staff only). Null removes it. Returns the old photo, for the app to delete.
create function public.member_set_photo(p_path text) returns text
language plpgsql security definer set search_path = '' as $$
declare
  v_me public.school_member := public.my_membership();
begin
  if v_me.user_id is null or v_me.role not in ('proprietor', 'school_admin', 'teacher', 'gate_officer') then
    raise exception 'Only staff can add a photo here.' using errcode = 'insufficient_privilege';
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

-- The proprietor or an admin changes (or with null, removes) the photo of someone they manage.
create function public.people_set_photo(p_user_id uuid, p_path text) returns text
language plpgsql security definer set search_path = '' as $$
declare
  v_me public.school_member := platform.require_people_manager();
  v_target public.school_member := platform.manageable_member(v_me, p_user_id);
begin
  perform platform.check_staff_photo_path(v_me.school_id, v_target.user_id, p_path);
  update public.school_member set photo_path = p_path, updated_at = now() where user_id = v_target.user_id;
  perform platform.school_log(v_me.school_id,
    case when p_path is null then 'staff_photo_removed'
         when v_target.photo_path is null then 'staff_photo_added'
         else 'staff_photo_changed' end,
    v_target.user_id);
  return v_target.photo_path;
end $$;

revoke all on function public.member_set_photo(text) from public, anon;
revoke all on function public.people_set_photo(uuid, text) from public, anon;
grant execute on function public.member_set_photo(text) to authenticated, service_role;
grant execute on function public.people_set_photo(uuid, text) to authenticated, service_role;
revoke all on function platform.check_staff_photo_path(uuid, uuid, text) from public, anon;

-- ---------- The signed-in person, now with their photo ----------

drop function public.member_me(text);
create function public.member_me(p_subdomain text)
returns table (user_id uuid, full_name text, role public.school_role, must_change_password boolean,
               school_name text, school_short_name text, two_step text, photo_path text)
language sql stable security definer set search_path = '' as $$
  select m.user_id, m.full_name, m.role, m.must_change_password, s.name, s.short_name,
         platform.two_step_state(m), m.photo_path
  from public.school_member m
  join platform.schools s on s.id = m.school_id
  where m.user_id = auth.uid() and m.status = 'active'
    and s.subdomain = lower(btrim(p_subdomain)) and s.status = 'active'
$$;
revoke all on function public.member_me(text) from public, anon;
grant execute on function public.member_me(text) to authenticated, service_role;
