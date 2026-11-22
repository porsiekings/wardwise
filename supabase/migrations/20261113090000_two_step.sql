-- Stage 10: two-step verification for proprietors and school admins (DECISIONS, 24 October
-- 2026, moved to Stage 10).
--
-- Proprietors and school admins sign in with their password and then a 6-digit code from an
-- authenticator app (Supabase Auth TOTP). Until a sign-in has passed that second step
-- (Supabase's "aal2" level), the database treats them as not signed in to their school:
-- every rule goes through my_membership(), so nothing of the school's can be read or changed.
-- Teachers, gate officers, parents and students are unchanged.
--
-- A lost phone: one of 10 single-use backup codes, shown once at set-up, removes the old
-- authenticator so a new one can be set up. The proprietor can reset a school admin's two-step,
-- and the Wardwise platform owner the proprietor's. Every step is in the school's audit log.

create function platform.needs_two_step(p_role public.school_role) returns boolean
language sql immutable set search_path = '' as $$
  select coalesce(p_role in ('proprietor', 'school_admin'), false)
$$;

-- Has this sign-in passed the second step?
create function platform.passed_two_step() returns boolean
language sql stable set search_path = '' as $$
  select coalesce(auth.jwt() ->> 'aal', '') = 'aal2'
$$;

-- The membership whatever the sign-in level. Only for the sign-in steps themselves,
-- never for reaching the school's data.
create function platform.signing_in_member() returns public.school_member
language sql stable security definer set search_path = '' as $$
  select * from public.school_member where user_id = auth.uid() and status = 'active'
$$;

create or replace function public.my_membership() returns public.school_member
language sql stable security definer set search_path = '' as $$
  select m.* from public.school_member m
  where m.user_id = auth.uid() and m.status = 'active'
    and (not platform.needs_two_step(m.role) or platform.passed_two_step())
$$;

-- Does this person have a working authenticator?
create function platform.has_authenticator(p_user uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from auth.mfa_factors f
                 where f.user_id = p_user and f.factor_type = 'totp' and f.status = 'verified')
$$;

-- 'not_needed' (other roles), 'setup' (no authenticator yet), 'verify' (enter today's code)
-- or 'done'.
create function platform.two_step_state(p_me public.school_member) returns text
language sql stable security definer set search_path = '' as $$
  select case
    when not platform.needs_two_step(p_me.role) then 'not_needed'
    when platform.passed_two_step() then 'done'
    when platform.has_authenticator(p_me.user_id) then 'verify'
    else 'setup' end
$$;

-- The sign-in log is written straight after the password, before the second step.
create or replace function public.member_signed_in() returns table (subdomain text, must_change_password boolean)
language plpgsql security definer set search_path = '' as $$
declare
  v_me public.school_member := platform.signing_in_member();
begin
  if v_me.user_id is null then return; end if;
  perform platform.school_log(v_me.school_id, 'signed_in');
  return query
    select s.subdomain, v_me.must_change_password
    from platform.schools s where s.id = v_me.school_id and s.status = 'active';
end $$;

-- The signed-in person at this school's address, now with where they are in two-step.
drop function public.member_me(text);
create function public.member_me(p_subdomain text)
returns table (user_id uuid, full_name text, role public.school_role, must_change_password boolean,
               school_name text, school_short_name text, two_step text)
language sql stable security definer set search_path = '' as $$
  select m.user_id, m.full_name, m.role, m.must_change_password, s.name, s.short_name,
         platform.two_step_state(m)
  from public.school_member m
  join platform.schools s on s.id = m.school_id
  where m.user_id = auth.uid() and m.status = 'active'
    and s.subdomain = lower(btrim(p_subdomain)) and s.status = 'active'
$$;
revoke all on function public.member_me(text) from public, anon;
grant execute on function public.member_me(text) to authenticated;

-- ---------- Backup codes ----------

create table public.two_step_backup_code (
  id         uuid primary key default gen_random_uuid(),
  school_id  uuid not null references platform.schools (id),
  user_id    uuid not null references auth.users (id) on delete cascade,
  code_hash  text not null,
  used_at    timestamptz,
  created_at timestamptz not null default now()
);
create index two_step_backup_code_user on public.two_step_backup_code (user_id) where used_at is null;
alter table public.two_step_backup_code enable row level security;
-- Nobody reads the codes, not even their owner: only the functions below touch them.
create policy two_step_backup_code_none on public.two_step_backup_code for select to authenticated
  using (school_id = public.my_school_id() and false);
revoke all on public.two_step_backup_code from anon, authenticated;

-- After setting up an authenticator: 10 new codes, shown once, kept only as hashes.
-- Any earlier unused codes stop working.
create function public.two_step_backup_codes_new() returns text[]
language plpgsql security definer set search_path = '' as $$
declare
  v_me public.school_member := public.my_membership();
  v_codes text[] := '{}';
  v_code text;
  v_alphabet constant text := 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  v_bytes bytea;
begin
  if v_me.user_id is null or not platform.needs_two_step(v_me.role) then
    raise exception 'Only a proprietor or school admin who has passed two-step can do this.'
      using errcode = 'insufficient_privilege';
  end if;
  delete from public.two_step_backup_code where user_id = v_me.user_id and used_at is null;
  for i in 1..10 loop
    v_bytes := extensions.gen_random_bytes(8);
    v_code := '';
    for j in 0..7 loop
      v_code := v_code || substr(v_alphabet, (get_byte(v_bytes, j) % length(v_alphabet)) + 1, 1);
    end loop;
    v_code := substr(v_code, 1, 4) || '-' || substr(v_code, 5, 4);
    v_codes := v_codes || v_code;
    insert into public.two_step_backup_code (school_id, user_id, code_hash)
    values (v_me.school_id, v_me.user_id, extensions.crypt(v_code, extensions.gen_salt('bf')));
  end loop;
  perform platform.school_log(v_me.school_id, 'two_step_set_up', v_me.user_id);
  return v_codes;
end $$;

-- How many backup codes are left (for the account page).
create function public.two_step_backup_codes_left() returns int
language sql stable security definer set search_path = '' as $$
  select count(*)::int from public.two_step_backup_code
  where user_id = (public.my_membership()).user_id and used_at is null
$$;

-- A lost phone: a backup code, after the password, removes the old authenticator so the
-- person can set up a new one. At most 5 wrong tries an hour.
create function public.two_step_use_backup_code(p_code text) returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  v_me public.school_member := platform.signing_in_member();
  v_code text := upper(regexp_replace(coalesce(p_code, ''), '[^A-Za-z0-9]', '', 'g'));
  v_row public.two_step_backup_code;
begin
  if v_me.user_id is null or not platform.needs_two_step(v_me.role) then
    raise exception 'Backup codes are only for proprietors and school admins.' using errcode = 'insufficient_privilege';
  end if;
  if (select count(*) from public.audit_log
       where actor_id = v_me.user_id and action = 'two_step_backup_wrong'
         and at > now() - interval '1 hour') >= 5 then
    raise exception 'Too many wrong backup codes. Wait an hour, or ask for your two-step to be reset.'
      using errcode = 'P0001';
  end if;
  v_code := substr(v_code, 1, 4) || '-' || substr(v_code, 5, 4);
  for v_row in select * from public.two_step_backup_code
                where user_id = v_me.user_id and used_at is null loop
    if v_row.code_hash = extensions.crypt(v_code, v_row.code_hash) then
      update public.two_step_backup_code set used_at = now() where id = v_row.id;
      delete from auth.mfa_factors where user_id = v_me.user_id;
      perform platform.school_log(v_me.school_id, 'two_step_backup_used', v_me.user_id);
      return true;
    end if;
  end loop;
  perform platform.school_log(v_me.school_id, 'two_step_backup_wrong', v_me.user_id);
  return false;
end $$;

-- Removes someone's authenticator and backup codes, so they set up two-step again.
create function platform.two_step_clear(p_user uuid) returns void
language sql security definer set search_path = '' as $$
  delete from auth.mfa_factors where user_id = p_user;
  delete from public.two_step_backup_code where user_id = p_user and used_at is null;
$$;

-- The proprietor resets a school admin's two-step (a lost phone and lost codes).
create function public.people_reset_two_step(p_user_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_me public.school_member := platform.require_people_manager();
  v_target public.school_member := platform.manageable_member(v_me, p_user_id);
begin
  if not platform.needs_two_step(v_target.role) then
    raise exception 'Only proprietors and school admins use two-step verification.' using errcode = 'P0001';
  end if;
  perform platform.two_step_clear(v_target.user_id);
  perform platform.school_log(v_me.school_id, 'two_step_reset', v_target.user_id);
end $$;

-- The Wardwise platform owner resets a school proprietor's two-step.
create function public.console_reset_two_step(p_school_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_proprietor uuid;
begin
  perform platform.require_owner();
  select user_id into v_proprietor from public.school_member
   where school_id = p_school_id and role = 'proprietor' and status = 'active';
  if v_proprietor is null then
    raise exception 'This school has no proprietor yet.' using errcode = 'no_data_found';
  end if;
  perform platform.two_step_clear(v_proprietor);
  perform platform.school_log(p_school_id, 'two_step_reset', v_proprietor, '{}', true);
  perform platform.log('two_step_reset', p_school_id, '{}');
end $$;

-- Does the proprietor have two-step set up? (owner console)
create function public.console_two_step_status(p_school_id uuid) returns boolean
language plpgsql stable security definer set search_path = '' as $$
begin
  perform platform.require_owner();
  return coalesce((select platform.has_authenticator(user_id) from public.school_member
                    where school_id = p_school_id and role = 'proprietor' and status = 'active'), false);
end $$;

-- Does a member have two-step set up? (People page, for the proprietor and admins)
create function public.people_two_step_status(p_user_id uuid) returns boolean
language plpgsql stable security definer set search_path = '' as $$
declare
  v_me public.school_member := platform.require_people_manager();
begin
  return coalesce((select platform.has_authenticator(user_id) from public.school_member
                    where user_id = p_user_id and school_id = v_me.school_id), false);
end $$;

revoke all on function platform.needs_two_step(public.school_role) from public, anon;
revoke all on function platform.signing_in_member() from public, anon, authenticated;
revoke all on function platform.has_authenticator(uuid) from public, anon, authenticated;
revoke all on function platform.two_step_clear(uuid) from public, anon, authenticated;
revoke all on function public.two_step_backup_codes_new() from public, anon;
revoke all on function public.two_step_backup_codes_left() from public, anon;
revoke all on function public.two_step_use_backup_code(text) from public, anon;
revoke all on function public.people_reset_two_step(uuid) from public, anon;
revoke all on function public.console_reset_two_step(uuid) from public, anon;
revoke all on function public.console_two_step_status(uuid) from public, anon;
revoke all on function public.people_two_step_status(uuid) from public, anon;
grant execute on function public.two_step_backup_codes_new() to authenticated;
grant execute on function public.two_step_backup_codes_left() to authenticated;
grant execute on function public.two_step_use_backup_code(text) to authenticated;
grant execute on function public.people_reset_two_step(uuid) to authenticated;
grant execute on function public.console_reset_two_step(uuid) to authenticated;
grant execute on function public.console_two_step_status(uuid) to authenticated;
grant execute on function public.people_two_step_status(uuid) to authenticated;
