-- Stage 10c-4 (owner, 24 November 2026): parent alerts by PUSH NOTIFICATION first.
--
-- A parent turns alerts on once on their phone ("Allow notifications"); the browser gives a
-- private address for that phone, stored here as a "push device". From then on, that parent's
-- gate and absence messages go by push. If no phone accepts the push, an SMS goes instead at
-- once. Parents who haven't turned alerts on keep today's route (WhatsApp, then SMS).
--
-- Still practice only (CLAUDE.md rule 5): the sender refuses real pushes to anyone but practice
-- numbers (0800 000 ...), see src/lib/messaging/push.ts.

-- ---------- A parent's phones ----------
create table public.push_device (
  id            uuid primary key default gen_random_uuid(),
  school_id     uuid not null references platform.schools (id),
  user_id       uuid not null,
  guardian_id   uuid not null,
  endpoint      text not null unique,      -- the phone's private push address, from the browser
  p256dh        text not null,             -- the phone's keys, so only it can read the alert
  auth          text not null,
  label         text not null,             -- "Android phone", for the parent's own list
  created_at    timestamptz not null default clock_timestamp(),
  last_used_at  timestamptz,
  foreign key (school_id, user_id) references public.school_member (school_id, user_id) on delete cascade,
  foreign key (school_id, guardian_id) references public.guardian (school_id, id) on delete cascade,
  constraint push_device_endpoint check (endpoint ~ '^https://[^\s]+$' and length(endpoint) <= 1000),
  constraint push_device_keys     check (p256dh ~ '^[A-Za-z0-9_=-]{20,200}$' and auth ~ '^[A-Za-z0-9_=-]{8,100}$'),
  constraint push_device_label    check (length(btrim(label)) between 2 and 60)
);
create index push_device_by_guardian on public.push_device (guardian_id);

alter table public.push_device enable row level security;

-- A parent sees only their own phones. Nobody else needs them: the sender uses the server key.
create policy push_device_read on public.push_device for select to authenticated
  using (school_id = public.my_school_id() and user_id = auth.uid());

revoke all on public.push_device from anon;
revoke insert, update, delete, truncate, references, trigger on public.push_device from authenticated;
grant select on public.push_device to authenticated;
grant all on public.push_device to service_role;

-- Turns alerts on for this phone (parents only). Calling it again for the same phone just
-- refreshes it. A phone used before by another account now belongs to this one. At most 5
-- phones per parent: the oldest goes.
create function public.push_device_add(p_endpoint text, p_p256dh text, p_auth text, p_label text)
returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_me public.school_member := public.my_membership();
  v_known boolean;
begin
  if v_me.user_id is null or v_me.role <> 'parent' or v_me.guardian_id is null then
    raise exception 'Only parents can turn on alerts.' using errcode = 'insufficient_privilege';
  end if;
  select exists (select 1 from public.push_device where endpoint = p_endpoint and user_id = v_me.user_id) into v_known;
  delete from public.push_device where endpoint = p_endpoint and user_id <> v_me.user_id;
  insert into public.push_device (school_id, user_id, guardian_id, endpoint, p256dh, auth, label)
  values (v_me.school_id, v_me.user_id, v_me.guardian_id, p_endpoint, p_p256dh, p_auth, btrim(coalesce(p_label, 'Phone')))
  on conflict (endpoint) do update set p256dh = excluded.p256dh, auth = excluded.auth, label = excluded.label;
  delete from public.push_device where id in (
    select id from public.push_device where user_id = v_me.user_id
    order by created_at desc offset 5);
  if not v_known then
    perform platform.school_log(v_me.school_id, 'push_device_added', v_me.user_id,
      jsonb_build_object('label', btrim(coalesce(p_label, 'Phone'))));
  end if;
end $$;

-- Turns alerts off for this phone.
create function public.push_device_remove(p_endpoint text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_me public.school_member := public.my_membership();
  v_label text;
begin
  if v_me.user_id is null then
    raise exception 'Please sign in again.' using errcode = 'insufficient_privilege';
  end if;
  delete from public.push_device where endpoint = p_endpoint and user_id = v_me.user_id returning label into v_label;
  if v_label is not null then
    perform platform.school_log(v_me.school_id, 'push_device_removed', v_me.user_id, jsonb_build_object('label', v_label));
  end if;
end $$;

-- ---------- Push in the message queue ----------
alter table public.message drop constraint message_channel;
alter table public.message add constraint message_channel check (channel in ('push', 'whatsapp', 'sms'));
alter table public.message drop constraint message_kind;
alter table public.message add constraint message_kind
  check (kind in ('check_in', 'check_in_late', 'check_out', 'check_out_early', 'absence', 'password_code', 'test_alert'));

-- As before, plus: a parent with a phone that allowed alerts gets a push.
create or replace function platform.queue_for_student(
  p_school_id uuid, p_student_id uuid, p_kind text, p_event_id uuid, p_at timestamptz)
returns int
language plpgsql security definer set search_path = '' as $$
declare
  v_school platform.schools;
  v_student public.student;
  v_body text;
  v_class text;
  v_count int := 0;
  g record;
begin
  select * into v_school from platform.schools where id = p_school_id;
  select * into v_student from public.student where id = p_student_id and school_id = p_school_id;
  select public.class_label(c.level, c.arm) into v_class from public.class c where c.id = v_student.class_id;
  v_body := platform.fill_template(platform.template_for(p_school_id, p_kind), v_school.short_name,
    split_part(btrim(v_student.full_name), ' ', 1), platform.clock(p_at, v_school.timezone), v_class);

  for g in
    select gu.* from public.student_guardian sg
    join public.guardian gu on gu.id = sg.guardian_id
    where sg.student_id = p_student_id and sg.school_id = p_school_id
    order by sg.is_primary desc, gu.full_name
  loop
    insert into public.message (school_id, guardian_id, student_id, event_id, kind, channel, to_phone, body, day,
                                status, not_sent_reason)
    values (p_school_id, g.id, p_student_id, p_event_id, p_kind,
            case when exists (select 1 from public.push_device d where d.guardian_id = g.id) then 'push' else 'whatsapp' end,
            g.phone, v_body,
            (p_at at time zone v_school.timezone)::date,
            case
              when g.consent_on is null then 'not_sent'
              when p_kind in ('check_in', 'check_in_late') and not g.notify_arrivals then 'not_sent'
              when p_kind in ('check_out', 'check_out_early') and not g.notify_departures then 'not_sent'
              else 'queued' end,
            case
              when g.consent_on is null then 'no_consent'
              when p_kind in ('check_in', 'check_in_late') and not g.notify_arrivals then 'parent_choice'
              when p_kind in ('check_out', 'check_out_early') and not g.notify_departures then 'parent_choice'
            end)
    on conflict do nothing;
    v_count := v_count + 1;
  end loop;
  return v_count;
end $$;

-- As before, plus: a push that no phone accepted is not tried again; an SMS goes at once
-- (not for a test alert, which only checks the phone).
create or replace function public.message_result(p_id uuid, p_ok boolean, p_provider_ref text, p_error text,
                                                 p_retry_seconds int default 60)
returns void
language plpgsql security definer set search_path = '' as $$
declare
  m public.message;
begin
  select * into m from public.message where id = p_id for update;
  if m.id is null or m.status <> 'sending' then return; end if;
  if p_ok then
    update public.message set status = 'sent', sent_at = now(), provider_ref = p_provider_ref, error = null
     where id = p_id;
  elsif m.channel <> 'push' and m.attempts < 3 then
    update public.message set status = 'queued', error = p_error,
      next_attempt_at = now() + make_interval(secs => greatest(0, p_retry_seconds) * m.attempts * m.attempts)
     where id = p_id;
  else
    update public.message set status = 'failed', error = p_error where id = p_id;
    if m.channel in ('push', 'whatsapp') and m.kind <> 'test_alert' then
      insert into public.message (school_id, guardian_id, student_id, event_id, kind, channel, to_phone, body, day,
                                  fallback_of)
      values (m.school_id, m.guardian_id, m.student_id, m.event_id, m.kind, 'sms', m.to_phone, m.body, m.day, m.id)
      on conflict do nothing;
    end if;
  end if;
end $$;

-- For the sender (server key only): the phones a push message goes to.
create function public.push_targets(p_message_id uuid)
returns table (endpoint text, p256dh text, auth text)
language sql stable security definer set search_path = '' as $$
  select d.endpoint, d.p256dh, d.auth
  from public.message m
  join public.push_device d on d.guardian_id = m.guardian_id and d.school_id = m.school_id
  where m.id = p_message_id and m.channel = 'push'
  order by d.created_at
$$;

-- For the sender: a phone took the alert (kept for the parent's list), or is gone for good
-- (the parent uninstalled or blocked it), so it is removed.
create function public.push_device_used(p_endpoint text, p_gone boolean) returns void
language sql security definer set search_path = '' as $$
  delete from public.push_device where endpoint = p_endpoint and p_gone;
  update public.push_device set last_used_at = now() where endpoint = p_endpoint and not p_gone;
$$;

-- A test alert to the signed-in parent's own phones. At most 5 an hour.
create function public.push_test() returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_me public.school_member := public.my_membership();
  v_school platform.schools;
  v_phone text;
begin
  if v_me.user_id is null or v_me.role <> 'parent' or v_me.guardian_id is null then
    raise exception 'Only parents can send a test alert.' using errcode = 'insufficient_privilege';
  end if;
  if not exists (select 1 from public.push_device where user_id = v_me.user_id) then
    raise exception 'Turn on alerts on this phone first.' using errcode = 'check_violation';
  end if;
  if (select count(*) from public.message where guardian_id = v_me.guardian_id and kind = 'test_alert'
        and created_at > now() - interval '1 hour') >= 5 then
    raise exception 'That''s enough test alerts for now. Try again in an hour.' using errcode = 'check_violation';
  end if;
  select * into v_school from platform.schools where id = v_me.school_id;
  select phone into v_phone from public.guardian where id = v_me.guardian_id;
  insert into public.message (school_id, guardian_id, kind, channel, to_phone, body, day)
  values (v_me.school_id, v_me.guardian_id, 'test_alert', 'push', v_phone,
          v_school.short_name || ': This is a test alert. Gate alerts are working on this phone.',
          (now() at time zone v_school.timezone)::date);
end $$;

-- The message log now says what an SMS stood in for (push or WhatsApp).
drop function public.messages_find(text, text, int);
create function public.messages_find(p_query text, p_status text, p_limit int default 100)
returns table (id uuid, created_at timestamptz, kind text, channel text, to_phone text, body text, status text,
               not_sent_reason text, attempts int, error text, fallback_of uuid, fallback_channel text,
               sent_at timestamptz, delivered_at timestamptz, student_id uuid, student_name text,
               guardian_id uuid, guardian_name text)
language sql stable security definer set search_path = '' as $$
  with me as (select school_id from platform.require_admin())
  select m.id, m.created_at, m.kind, m.channel, m.to_phone, m.body, m.status, m.not_sent_reason, m.attempts,
         m.error, m.fallback_of, f.channel, m.sent_at, m.delivered_at, m.student_id, s.full_name, m.guardian_id,
         g.full_name
  from public.message m
  cross join me
  left join public.message f on f.id = m.fallback_of
  left join public.student s on s.id = m.student_id
  left join public.guardian g on g.id = m.guardian_id
  where m.school_id = me.school_id and m.kind <> 'password_code'
    and (coalesce(p_status, '') = '' or m.status = p_status)
    and (length(btrim(coalesce(p_query, ''))) < 2
         or s.full_name ilike '%' || btrim(p_query) || '%'
         or g.full_name ilike '%' || btrim(p_query) || '%'
         or m.to_phone like '%' || regexp_replace(btrim(p_query), '^0', '') || '%'
         or m.to_phone = public.normalise_phone(p_query))
  order by m.created_at desc
  limit greatest(1, least(p_limit, 500))
$$;

-- Push alerts are free, so they don't count against the school's monthly message limit.
create or replace function public.message_budget_status()
returns table (used int, budget int, level text)
language sql stable security definer set search_path = '' as $$
  with me as (select school_id from platform.require_admin()),
  sc as (select s.* from platform.schools s, me where s.id = me.school_id),
  n as (
    select count(*)::int as used from public.message m, me, sc
    where m.school_id = me.school_id and m.status <> 'not_sent' and m.kind <> 'password_code' and m.channel <> 'push'
      and date_trunc('month', m.created_at at time zone sc.timezone) = date_trunc('month', now() at time zone sc.timezone))
  select n.used, sc.monthly_message_budget,
         case when sc.monthly_message_budget is null then 'none'
              when n.used >= sc.monthly_message_budget then 'reached'
              when n.used >= sc.monthly_message_budget * 0.8 then 'near'
              else 'ok' end
  from n, sc
$$;

-- ---------- Rights (written down, as in 20261124090000_explicit_grants.sql) ----------
revoke all on function public.push_device_add(text, text, text, text) from public, anon, authenticated, service_role;
revoke all on function public.push_device_remove(text) from public, anon, authenticated, service_role;
revoke all on function public.push_test() from public, anon, authenticated, service_role;
revoke all on function public.push_targets(uuid) from public, anon, authenticated, service_role;
revoke all on function public.push_device_used(text, boolean) from public, anon, authenticated, service_role;
revoke all on function public.messages_find(text, text, int) from public, anon, authenticated, service_role;
grant execute on function public.push_device_add(text, text, text, text) to authenticated, service_role;
grant execute on function public.push_device_remove(text) to authenticated, service_role;
grant execute on function public.push_test() to authenticated, service_role;
grant execute on function public.push_targets(uuid) to service_role;
grant execute on function public.push_device_used(text, boolean) to service_role;
grant execute on function public.messages_find(text, text, int) to authenticated, service_role;
