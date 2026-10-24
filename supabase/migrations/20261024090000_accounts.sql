-- Stage 2: accounts, the six roles, and each school's audit log.
--
-- Every person belongs to exactly one school (school_member.user_id is unique),
-- so there is no school switching (DECISIONS v1.2 item 3). Who someone is and
-- which school they belong to is always read here, on the server, never from the browser.
-- Changes to people go only through the checked functions below; each writes an audit row.

create type public.school_role as enum
  ('proprietor', 'school_admin', 'teacher', 'gate_officer', 'parent', 'student');

-- ---------- Members ----------

create table public.school_member (
  school_id             uuid not null references platform.schools (id),
  user_id               uuid not null references auth.users (id),
  full_name             text not null,
  email                 text,
  phone                 text,                         -- +234XXXXXXXXXX
  role                  public.school_role not null,
  status                text not null default 'active',
  must_change_password  boolean not null default true,
  guardian_id           uuid,                         -- parent accounts (Stage 4)
  student_id            uuid,                         -- student accounts (Stage 4)
  created_at            timestamptz not null default now(),
  created_by            uuid references auth.users (id),
  updated_at            timestamptz not null default now(),

  primary key (school_id, user_id),
  constraint school_member_one_school      unique (user_id),
  constraint school_member_name_length     check (length(btrim(full_name)) between 2 and 120),
  constraint school_member_status          check (status in ('active', 'disabled')),
  constraint school_member_contact         check (email is not null or phone is not null),
  constraint school_member_phone_format    check (phone ~ '^\+234[0-9]{10}$')
);

-- DECISIONS v1.2 item 5: each school has exactly one (active) proprietor.
create unique index school_member_one_proprietor
  on public.school_member (school_id) where role = 'proprietor' and status = 'active';

-- ---------- Each school's audit log (FR-16) ----------

create table public.audit_log (
  id                 bigint generated always as identity primary key,
  school_id          uuid not null references platform.schools (id),
  at                 timestamptz not null default now(),
  actor_id           uuid references auth.users (id),
  actor_name         text,                 -- kept as written, even if the person later leaves
  by_platform_owner  boolean not null default false,
  action             text not null,        -- signed_in, account_added, role_changed, account_disabled, ...
  target_user_id     uuid references auth.users (id),
  target_name        text,
  details            jsonb not null default '{}'
);
create index audit_log_by_school on public.audit_log (school_id, at desc);

create trigger audit_log_add_only before update or delete on public.audit_log
  for each row execute function platform.block_change();
create trigger audit_log_no_truncate before truncate on public.audit_log
  for each statement execute function platform.block_change();

-- ---------- Who is asking? ----------

-- The signed-in person's active membership, or nothing.
create function public.my_membership() returns public.school_member
language sql stable security definer set search_path = '' as $$
  select * from public.school_member where user_id = auth.uid() and status = 'active'
$$;

create function public.my_school_id() returns uuid
language sql stable security definer set search_path = '' as $$
  select (public.my_membership()).school_id
$$;

create function public.my_role() returns public.school_role
language sql stable security definer set search_path = '' as $$
  select (public.my_membership()).role
$$;

create function public.is_school_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(public.my_role() in ('proprietor', 'school_admin'), false)
$$;

-- Which roles may an actor manage? Proprietor: admins and staff. School admin: staff only.
-- Parent and student accounts are added in Stage 4. Proprietors are set only from the owner console.
create function public.can_manage_role(p_actor public.school_role, p_target public.school_role) returns boolean
language sql immutable set search_path = '' as $$
  select case p_actor
    when 'proprietor'   then p_target in ('school_admin', 'teacher', 'gate_officer')
    when 'school_admin' then p_target in ('teacher', 'gate_officer')
    else false
  end
$$;

-- ---------- Access rules: school first, then role ----------

alter table public.school_member enable row level security;
alter table public.audit_log     enable row level security;

-- You see your own record; the proprietor and school admins see everyone at their school.
create policy member_read on public.school_member for select to authenticated
  using (school_id = public.my_school_id() and (user_id = auth.uid() or public.is_school_admin()));

create policy audit_read on public.audit_log for select to authenticated
  using (school_id = public.my_school_id() and public.is_school_admin());

-- No insert, update or delete rules: changes happen only through the functions below.

-- ---------- Helpers for the functions below ----------

create function platform.school_log(
  p_school_id uuid, p_action text, p_target uuid default null, p_details jsonb default '{}',
  p_by_owner boolean default false)
returns void language sql security definer set search_path = '' as $$
  insert into public.audit_log
    (school_id, actor_id, actor_name, by_platform_owner, action, target_user_id, target_name, details)
  values (
    p_school_id,
    auth.uid(),
    case when p_by_owner then 'Wardwise platform owner'
         else (select full_name from public.school_member where user_id = auth.uid()) end,
    p_by_owner,
    p_action,
    p_target,
    (select full_name from public.school_member where user_id = p_target),
    coalesce(p_details, '{}'))
$$;

-- The actor's membership, refusing anyone who may not manage people.
create function platform.require_people_manager() returns public.school_member
language plpgsql stable security definer set search_path = '' as $$
declare
  v_me public.school_member := public.my_membership();
begin
  if v_me.user_id is null or v_me.role not in ('proprietor', 'school_admin') then
    raise exception 'Only the proprietor or a school admin can do this.' using errcode = 'insufficient_privilege';
  end if;
  return v_me;
end $$;

-- A member of the actor's own school whom the actor may manage (never themselves).
create function platform.manageable_member(p_me public.school_member, p_target uuid) returns public.school_member
language plpgsql stable security definer set search_path = '' as $$
declare
  v_target public.school_member;
begin
  select * into v_target from public.school_member
   where user_id = p_target and school_id = p_me.school_id;
  -- Someone at another school looks exactly like someone who doesn't exist.
  if v_target.user_id is null then
    raise exception 'Person not found.' using errcode = 'no_data_found';
  end if;
  if v_target.user_id = p_me.user_id then
    raise exception 'You cannot change your own account here.' using errcode = 'insufficient_privilege';
  end if;
  if not public.can_manage_role(p_me.role, v_target.role) then
    raise exception 'You cannot manage this person''s account.' using errcode = 'insufficient_privilege';
  end if;
  return v_target;
end $$;

-- A sign-in account the app has just created and that belongs nowhere yet.
create function platform.check_new_account(p_user_id uuid) returns void
language plpgsql stable security definer set search_path = '' as $$
begin
  if not exists (select 1 from auth.users where id = p_user_id and created_at > now() - interval '10 minutes')
     or exists (select 1 from public.school_member where user_id = p_user_id)
     or exists (select 1 from platform.owners where user_id = p_user_id) then
    raise exception 'That sign-in account cannot be added.' using errcode = 'insufficient_privilege';
  end if;
end $$;

-- ---------- For the signed-in person ----------

-- Called right after sign-in. Returns the person's school address, so the app can refuse
-- a sign-in at another school's address; logs the sign-in.
create function public.member_signed_in() returns table (subdomain text, must_change_password boolean)
language plpgsql security definer set search_path = '' as $$
declare
  v_me public.school_member := public.my_membership();
begin
  if v_me.user_id is null then return; end if;
  perform platform.school_log(v_me.school_id, 'signed_in');
  return query
    select s.subdomain, v_me.must_change_password
    from platform.schools s where s.id = v_me.school_id and s.status = 'active';
end $$;

-- The signed-in person's details for their pages, or nothing if they are not active at this school.
create function public.member_me(p_subdomain text)
returns table (user_id uuid, full_name text, role public.school_role, must_change_password boolean,
               school_name text, school_short_name text)
language sql stable security definer set search_path = '' as $$
  select m.user_id, m.full_name, m.role, m.must_change_password, s.name, s.short_name
  from public.school_member m
  join platform.schools s on s.id = m.school_id
  where m.user_id = auth.uid() and m.status = 'active'
    and s.subdomain = lower(btrim(p_subdomain)) and s.status = 'active'
$$;

create function public.member_password_changed() returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_me public.school_member := public.my_membership();
begin
  if v_me.user_id is null then return; end if;
  update public.school_member set must_change_password = false, updated_at = now()
   where user_id = v_me.user_id;
  perform platform.school_log(v_me.school_id, 'password_changed', v_me.user_id);
end $$;

-- ---------- Managing people (proprietor and school admins) ----------

-- Step 1 (before the app creates the sign-in account): may I add this role?
create function public.people_check_add(p_role public.school_role) returns void
language plpgsql stable security definer set search_path = '' as $$
declare
  v_me public.school_member := platform.require_people_manager();
begin
  if not public.can_manage_role(v_me.role, p_role) then
    raise exception 'You cannot add this kind of account.' using errcode = 'insufficient_privilege';
  end if;
end $$;

-- Step 2: attach the newly created sign-in account to my school.
create function public.people_add(
  p_user_id uuid, p_full_name text, p_email text, p_phone text, p_role public.school_role)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_me public.school_member := platform.require_people_manager();
begin
  if not public.can_manage_role(v_me.role, p_role) then
    raise exception 'You cannot add this kind of account.' using errcode = 'insufficient_privilege';
  end if;
  perform platform.check_new_account(p_user_id);
  insert into public.school_member (school_id, user_id, full_name, email, phone, role, created_by)
  values (v_me.school_id, p_user_id, btrim(p_full_name), nullif(lower(btrim(p_email)), ''),
          nullif(btrim(p_phone), ''), p_role, v_me.user_id);
  perform platform.school_log(v_me.school_id, 'account_added', p_user_id, jsonb_build_object('role', p_role));
end $$;

create function public.people_set_role(p_user_id uuid, p_role public.school_role) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_me public.school_member := platform.require_people_manager();
  v_target public.school_member := platform.manageable_member(v_me, p_user_id);
begin
  if not public.can_manage_role(v_me.role, p_role) then
    raise exception 'You cannot give this role.' using errcode = 'insufficient_privilege';
  end if;
  if v_target.role = p_role then return; end if;
  update public.school_member set role = p_role, updated_at = now() where user_id = p_user_id;
  perform platform.school_log(v_me.school_id, 'role_changed', p_user_id,
    jsonb_build_object('from', v_target.role, 'to', p_role));
end $$;

-- Switching off works instantly: every access rule checks status = 'active'.
create function public.people_set_status(p_user_id uuid, p_status text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_me public.school_member := platform.require_people_manager();
  v_target public.school_member := platform.manageable_member(v_me, p_user_id);
begin
  if p_status not in ('active', 'disabled') or v_target.status = p_status then return; end if;
  update public.school_member set status = p_status, updated_at = now() where user_id = p_user_id;
  perform platform.school_log(v_me.school_id,
    case p_status when 'disabled' then 'account_disabled' else 'account_enabled' end, p_user_id);
end $$;

-- Before the app sets a new temporary password: checks permission, forces a change at next sign-in.
create function public.people_prepare_temporary_password(p_user_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_me public.school_member := platform.require_people_manager();
  v_target public.school_member := platform.manageable_member(v_me, p_user_id);
begin
  update public.school_member set must_change_password = true, updated_at = now() where user_id = p_user_id;
  perform platform.school_log(v_me.school_id, 'temporary_password_set', v_target.user_id);
end $$;

-- ---------- Owner console: each school's proprietor ----------

create function public.console_get_proprietor(p_school_id uuid)
returns table (user_id uuid, full_name text, email text, phone text, must_change_password boolean)
language plpgsql security definer set search_path = '' as $$
begin
  perform platform.require_owner();
  -- Any look at a school's people by the owner is recorded in that school's own log.
  perform platform.school_log(p_school_id, 'owner_viewed_proprietor', null, '{}', true);
  return query
    select m.user_id, m.full_name, m.email, m.phone, m.must_change_password
    from public.school_member m
    where m.school_id = p_school_id and m.role = 'proprietor' and m.status = 'active';
end $$;

-- Sets (or replaces) a school's proprietor with a sign-in account the app has just created.
-- Returns the replaced proprietor's account, so the app can switch off their sign-in too.
create function public.console_set_proprietor(
  p_school_id uuid, p_user_id uuid, p_full_name text, p_email text, p_phone text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_old uuid;
begin
  perform platform.require_owner();
  perform platform.check_new_account(p_user_id);
  if not exists (select 1 from platform.schools where id = p_school_id) then
    raise exception 'School not found.' using errcode = 'no_data_found';
  end if;
  update public.school_member set status = 'disabled', updated_at = now()
   where school_id = p_school_id and role = 'proprietor' and status = 'active'
  returning user_id into v_old;
  if v_old is not null then
    perform platform.school_log(p_school_id, 'proprietor_replaced', v_old, '{}', true);
  end if;
  insert into public.school_member (school_id, user_id, full_name, email, phone, role, created_by)
  values (p_school_id, p_user_id, btrim(p_full_name), nullif(lower(btrim(p_email)), ''),
          nullif(btrim(p_phone), ''), 'proprietor', auth.uid());
  perform platform.school_log(p_school_id, 'proprietor_set', p_user_id, '{}', true);
  perform platform.log('proprietor_set', p_school_id, jsonb_build_object('name', btrim(p_full_name)));
  return v_old;
end $$;

-- ---------- Demo accounts (server secret key only; npm run demo:accounts) ----------

create function public.platform_seed_member(
  p_subdomain text, p_user_id uuid, p_full_name text, p_email text, p_phone text, p_role public.school_role)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_school uuid;
begin
  select id into v_school from platform.schools where subdomain = p_subdomain;
  if v_school is null then
    raise exception 'School not found.' using errcode = 'no_data_found';
  end if;
  insert into public.school_member
    (school_id, user_id, full_name, email, phone, role, must_change_password)
  values (v_school, p_user_id, p_full_name, nullif(lower(p_email), ''), nullif(p_phone, ''), p_role, false)
  on conflict (user_id) do update set full_name = excluded.full_name, role = excluded.role,
    status = 'active', updated_at = now();
end $$;

-- ---------- Who may call what ----------

revoke all on all functions in schema platform from public, anon, authenticated;

revoke all on function public.my_membership() from public, anon;
revoke all on function public.my_school_id() from public, anon;
revoke all on function public.my_role() from public, anon;
revoke all on function public.is_school_admin() from public, anon;
revoke all on function public.can_manage_role(public.school_role, public.school_role) from public, anon;
revoke all on function public.member_signed_in() from public, anon;
revoke all on function public.member_me(text) from public, anon;
revoke all on function public.member_password_changed() from public, anon;
revoke all on function public.people_check_add(public.school_role) from public, anon;
revoke all on function public.people_add(uuid, text, text, text, public.school_role) from public, anon;
revoke all on function public.people_set_role(uuid, public.school_role) from public, anon;
revoke all on function public.people_set_status(uuid, text) from public, anon;
revoke all on function public.people_prepare_temporary_password(uuid) from public, anon;
revoke all on function public.console_get_proprietor(uuid) from public, anon;
revoke all on function public.console_set_proprietor(uuid, uuid, text, text, text) from public, anon;
revoke all on function public.platform_seed_member(text, uuid, text, text, text, public.school_role)
  from public, anon, authenticated;

grant execute on function public.my_membership() to authenticated;
grant execute on function public.my_school_id() to authenticated;
grant execute on function public.my_role() to authenticated;
grant execute on function public.is_school_admin() to authenticated;
grant execute on function public.can_manage_role(public.school_role, public.school_role) to authenticated;
grant execute on function public.member_signed_in() to authenticated;
grant execute on function public.member_me(text) to authenticated;
grant execute on function public.member_password_changed() to authenticated;
grant execute on function public.people_check_add(public.school_role) to authenticated;
grant execute on function public.people_add(uuid, text, text, text, public.school_role) to authenticated;
grant execute on function public.people_set_role(uuid, public.school_role) to authenticated;
grant execute on function public.people_set_status(uuid, text) to authenticated;
grant execute on function public.people_prepare_temporary_password(uuid) to authenticated;
grant execute on function public.console_get_proprietor(uuid) to authenticated;
grant execute on function public.console_set_proprietor(uuid, uuid, text, text, text) to authenticated;
grant execute on function public.platform_seed_member(text, uuid, text, text, text, public.school_role)
  to service_role;

-- Browser roles never write these tables directly (the access rules above already
-- refuse it; taking the rights away as well makes that doubly sure).
revoke insert, update, delete, truncate on public.school_member from anon, authenticated;
revoke insert, update, delete, truncate on public.audit_log from anon, authenticated;
revoke all on public.school_member from anon;
revoke all on public.audit_log from anon;
