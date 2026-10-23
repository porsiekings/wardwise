-- Stage 1: platform foundation.
--
-- The "platform" schema holds the few tables that sit ABOVE schools:
-- the list of schools, the platform owner, and the console log.
-- The browser cannot reach this schema at all. It is used only through the
-- checked functions at the bottom of this file. School data (Stage 2 onward)
-- lives in "public", where every table has school_id (CLAUDE.md rule 2).

create schema platform;
revoke all on schema platform from public, anon, authenticated;

-- ---------- Readability checks for school colours (docs/DESIGN.md) ----------

-- Relative luminance of a #RRGGBB colour (WCAG 2).
create function platform.luminance(hex text) returns numeric
language sql immutable strict set search_path = '' as $$
  select 0.2126 * c[1] + 0.7152 * c[2] + 0.0722 * c[3]
  from (
    select array_agg(
      case when v <= 0.04045 then v / 12.92 else power((v + 0.055) / 1.055, 2.4) end
      order by i) as c
    from (
      select i, ('x' || lpad(substr(hex, 2 * i, 2), 8, '0'))::bit(32)::int / 255.0 as v
      from generate_series(1, 3) as i
    ) channels
  ) rgb
$$;

-- Contrast ratio between two #RRGGBB colours, for example 4.5 for 4.5:1.
create function platform.contrast(a text, b text) returns numeric
language sql immutable strict set search_path = '' as $$
  select (greatest(la, lb) + 0.05) / (least(la, lb) + 0.05)
  from (select platform.luminance(a) as la, platform.luminance(b) as lb) l
$$;

-- ---------- Schools ----------

create type platform.school_status as enum ('active', 'disabled');

create table platform.schools (
  id                        uuid primary key default gen_random_uuid(),
  name                      text not null,
  short_name                text not null,
  subdomain                 text not null,
  brand_color               text not null,
  tint_color                text not null,
  logo_path                 text,                                   -- upload arrives in Stage 3
  address                   text,
  timezone                  text not null default 'Africa/Lagos',
  start_time                time,                                   -- empty until the school confirms;
  late_after                time,                                   -- the gate (Stage 6) needs all three
  close_time                time,
  duplicate_window_seconds  int  not null default 30,
  absence_alert_time        time not null default '09:00',
  absence_auto_send         boolean not null default false,
  monthly_message_budget    int,
  status                    platform.school_status not null default 'active',
  created_at                timestamptz not null default now(),
  created_by                uuid references auth.users (id),
  updated_at                timestamptz not null default now(),

  constraint schools_subdomain_key       unique (subdomain),
  constraint schools_name_length         check (length(btrim(name)) between 2 and 120),
  constraint schools_short_name_length   check (length(btrim(short_name)) between 2 and 40),
  -- 3 to 30 characters: lowercase letters, digits and hyphens, not starting or ending with a hyphen
  constraint schools_subdomain_format    check (subdomain ~ '^[a-z0-9][a-z0-9-]{1,28}[a-z0-9]$'),
  constraint schools_subdomain_reserved  check (subdomain not in
    ('www', 'console', 'admin', 'api', 'app', 'mail', 'support', 'status')),
  constraint schools_brand_color_format  check (brand_color ~ '^#[0-9A-F]{6}$'),
  constraint schools_tint_color_format   check (tint_color ~ '^#[0-9A-F]{6}$'),
  -- White text must be readable on the brand colour; ink text on the tint.
  constraint schools_brand_readable      check (platform.contrast(brand_color, '#FFFFFF') >= 4.5),
  constraint schools_tint_readable       check (platform.contrast(tint_color, '#13202F') >= 4.5),
  constraint schools_duplicate_window    check (duplicate_window_seconds between 5 and 300),
  constraint schools_message_budget      check (monthly_message_budget >= 0)
);

-- ---------- Platform owner ----------

create table platform.owners (
  user_id     uuid primary key references auth.users (id),
  full_name   text not null,
  created_at  timestamptz not null default now()
);

-- ---------- Console log (add-only) ----------

create table platform.audit_log (
  id         bigint generated always as identity primary key,
  at         timestamptz not null default now(),
  actor_id   uuid references auth.users (id),
  action     text not null,            -- console_sign_in, school_added, school_updated, school_disabled, school_enabled
  school_id  uuid references platform.schools (id),
  details    jsonb not null default '{}'
);

-- ---------- Things that must never happen ----------

create function platform.block_change() returns trigger
language plpgsql set search_path = '' as $$
begin
  raise exception '% rows cannot be %d', tg_table_name, lower(tg_op)
    using errcode = 'restrict_violation';
end $$;

create trigger audit_log_add_only before update or delete on platform.audit_log
  for each row execute function platform.block_change();
create trigger audit_log_no_truncate before truncate on platform.audit_log
  for each statement execute function platform.block_change();
create trigger schools_no_delete before delete on platform.schools
  for each row execute function platform.block_change();
create trigger schools_no_truncate before truncate on platform.schools
  for each statement execute function platform.block_change();

-- Locked: no access rules means nobody but the database owner gets in.
alter table platform.schools   enable row level security;
alter table platform.owners    enable row level security;
alter table platform.audit_log enable row level security;

-- ---------- Helpers ----------

create function platform.is_owner() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from platform.owners where user_id = auth.uid())
$$;

create function platform.require_owner() returns void
language plpgsql stable security definer set search_path = '' as $$
begin
  if not platform.is_owner() then
    raise exception 'Only the platform owner can do this.'
      using errcode = 'insufficient_privilege';
  end if;
end $$;

create function platform.log(p_action text, p_school_id uuid, p_details jsonb default '{}')
returns void language sql security definer set search_path = '' as $$
  insert into platform.audit_log (actor_id, action, school_id, details)
  values (auth.uid(), p_action, p_school_id, coalesce(p_details, '{}'))
$$;

-- ---------- Public: what a school's web address may show ----------

create function public.school_public(p_subdomain text)
returns table (name text, short_name text, subdomain text, brand_color text, tint_color text, logo_path text)
language sql stable security definer set search_path = '' as $$
  select s.name, s.short_name, s.subdomain, s.brand_color, s.tint_color, s.logo_path
  from platform.schools s
  where s.subdomain = lower(btrim(p_subdomain))
    and s.status = 'active'
$$;

-- ---------- Owner console (each checks the owner, and logs changes) ----------

create function public.console_log_sign_in() returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform platform.require_owner();
  perform platform.log('console_sign_in', null);
end $$;

create function public.console_list_schools()
returns table (id uuid, name text, short_name text, subdomain text, brand_color text, tint_color text,
               address text, status text, created_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform platform.require_owner();
  return query
    select s.id, s.name, s.short_name, s.subdomain, s.brand_color, s.tint_color,
           s.address, s.status::text, s.created_at
    from platform.schools s
    order by s.name;
end $$;

create function public.console_add_school(
  p_name text, p_short_name text, p_subdomain text,
  p_brand_color text, p_tint_color text, p_address text default null)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid;
begin
  perform platform.require_owner();
  insert into platform.schools (name, short_name, subdomain, brand_color, tint_color, address, created_by)
  values (btrim(p_name), btrim(p_short_name), lower(btrim(p_subdomain)),
          upper(btrim(p_brand_color)), upper(btrim(p_tint_color)), nullif(btrim(p_address), ''), auth.uid())
  returning id into v_id;
  perform platform.log('school_added', v_id,
    jsonb_build_object('name', btrim(p_name), 'subdomain', lower(btrim(p_subdomain))));
  return v_id;
end $$;

-- The web address cannot change after creation, so printed links and cards keep working.
-- Returns the web address, so the app can refresh that school's page.
create function public.console_update_school(
  p_id uuid, p_name text, p_short_name text,
  p_brand_color text, p_tint_color text, p_address text default null)
returns text language plpgsql security definer set search_path = '' as $$
declare
  v_before platform.schools;
  v_after  platform.schools;
begin
  perform platform.require_owner();
  select * into v_before from platform.schools where id = p_id;
  if not found then
    raise exception 'School not found.' using errcode = 'no_data_found';
  end if;
  update platform.schools
     set name = btrim(p_name),
         short_name = btrim(p_short_name),
         brand_color = upper(btrim(p_brand_color)),
         tint_color = upper(btrim(p_tint_color)),
         address = nullif(btrim(p_address), ''),
         updated_at = now()
   where id = p_id
  returning * into v_after;
  perform platform.log('school_updated', p_id, jsonb_build_object(
    'before', jsonb_build_object('name', v_before.name, 'short_name', v_before.short_name,
      'brand_color', v_before.brand_color, 'tint_color', v_before.tint_color, 'address', v_before.address),
    'after', jsonb_build_object('name', v_after.name, 'short_name', v_after.short_name,
      'brand_color', v_after.brand_color, 'tint_color', v_after.tint_color, 'address', v_after.address)));
  return v_after.subdomain;
end $$;

-- Returns the web address, so the app can refresh that school's page.
create function public.console_set_school_status(p_id uuid, p_status text)
returns text language plpgsql security definer set search_path = '' as $$
declare
  v_subdomain text;
begin
  perform platform.require_owner();
  update platform.schools
     set status = p_status::platform.school_status, updated_at = now()
   where id = p_id and status <> p_status::platform.school_status;
  if found then
    perform platform.log(case p_status when 'disabled' then 'school_disabled' else 'school_enabled' end, p_id);
  end if;
  select subdomain into v_subdomain from platform.schools where id = p_id;
  return v_subdomain;
end $$;

create function public.console_audit_log(p_limit int default 100)
returns table (at timestamptz, actor_email text, action text, school_name text, details jsonb)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform platform.require_owner();
  return query
    select l.at, u.email::text, l.action, s.name, l.details
    from platform.audit_log l
    left join auth.users u on u.id = l.actor_id
    left join platform.schools s on s.id = l.school_id
    order by l.at desc, l.id desc
    limit least(greatest(p_limit, 1), 500);
end $$;

-- ---------- Who may call what ----------
-- Supabase lets everyone call new functions by default, so take that away first.

revoke all on all functions in schema platform from public, anon, authenticated;

revoke all on function public.school_public(text) from public;
grant execute on function public.school_public(text) to anon, authenticated;

revoke all on function public.console_log_sign_in() from public, anon;
revoke all on function public.console_list_schools() from public, anon;
revoke all on function public.console_add_school(text, text, text, text, text, text) from public, anon;
revoke all on function public.console_update_school(uuid, text, text, text, text, text) from public, anon;
revoke all on function public.console_set_school_status(uuid, text) from public, anon;
revoke all on function public.console_audit_log(int) from public, anon;
grant execute on function public.console_log_sign_in() to authenticated;
grant execute on function public.console_list_schools() to authenticated;
grant execute on function public.console_add_school(text, text, text, text, text, text) to authenticated;
grant execute on function public.console_update_school(uuid, text, text, text, text, text) to authenticated;
grant execute on function public.console_set_school_status(uuid, text) to authenticated;
grant execute on function public.console_audit_log(int) to authenticated;

-- ---------- Registering the platform owner ----------
-- Only callable with the server's secret key (service_role), never from a browser.
-- Used by `npm run owner:create` and the browser-test setup.
create function public.platform_register_owner(p_user_id uuid, p_full_name text)
returns void language sql security definer set search_path = '' as $$
  insert into platform.owners (user_id, full_name)
  values (p_user_id, btrim(p_full_name))
  on conflict (user_id) do update set full_name = excluded.full_name
$$;

revoke all on function public.platform_register_owner(uuid, text) from public, anon, authenticated;
grant execute on function public.platform_register_owner(uuid, text) to service_role;
