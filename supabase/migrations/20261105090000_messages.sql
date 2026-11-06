-- Stage 7: parent notifications (PRD 6.6), in SANDBOX MODE ONLY (CLAUDE.md rule 5).
--
-- The gate never waits for sending: each scan writes its messages to a queue in the same
-- step (platform.queue_parent_messages). A sender on the server takes them from the queue,
-- sends them, and reports back. WhatsApp first; after 3 failed tries an SMS takes its place
-- (FR-6.4). Every message keeps its status: queued, sending, sent, delivered, failed, or
-- not_sent with the reason (no consent, the parent's choice).
--
-- Only parents with consent recorded are messaged (NDPA; DECISIONS, Stage 4). In this stage
-- the only sender is a practice one that never contacts a real phone.

-- ---------- What parents asked for (FR-6.6) ----------
-- Arrival and departure messages can be switched off per parent. Absence alerts can't: they
-- are safety alerts.
alter table public.guardian
  add column notify_arrivals boolean not null default true,
  add column notify_departures boolean not null default true;

-- ---------- The school's own wording (FR-6.7) ----------
create table public.message_template (
  school_id   uuid not null references platform.schools (id),
  kind        text not null,
  body        text not null,
  updated_at  timestamptz not null default now(),
  updated_by  uuid references auth.users (id),
  primary key (school_id, kind),
  constraint message_template_kind check (kind in ('check_in', 'check_in_late', 'check_out', 'check_out_early', 'absence')),
  constraint message_template_body check (length(btrim(body)) between 10 and 300)
);

-- Wardwise's wording, used until a school writes its own.
create function platform.default_template(p_kind text) returns text
language sql immutable set search_path = '' as $$
  select case p_kind
    when 'check_in'        then '{school}: {first_name} arrived at school at {time}.'
    when 'check_in_late'   then '{school}: {first_name} arrived late at {time}.'
    when 'check_out'       then '{school}: {first_name} left school at {time}.'
    when 'check_out_early' then '{school}: {first_name} left school early at {time}.'
    when 'absence'         then '{school}: {first_name} has not arrived at school today. Please contact the school.'
  end
$$;

-- ---------- The queue and the log (FR-6.4, FR-6.8) ----------
create table public.message (
  id               uuid primary key default gen_random_uuid(),
  school_id        uuid not null references platform.schools (id),
  guardian_id      uuid,
  student_id       uuid,
  event_id         uuid references public.attendance_event (id),
  kind             text not null,
  channel          text not null,
  to_phone         text not null,
  body             text not null,
  day              date not null,                       -- the school day it belongs to
  status           text not null default 'queued',
  not_sent_reason  text,
  attempts         int not null default 0,
  next_attempt_at  timestamptz not null default now(),
  fallback_of      uuid references public.message (id), -- the SMS sent because WhatsApp failed
  provider_ref     text,
  error            text,
  created_at       timestamptz not null default now(),
  sent_at          timestamptz,
  delivered_at     timestamptz,
  foreign key (school_id, guardian_id) references public.guardian (school_id, id),
  foreign key (school_id, student_id) references public.student (school_id, id),
  constraint message_kind    check (kind in ('check_in', 'check_in_late', 'check_out', 'check_out_early', 'absence', 'password_code')),
  constraint message_channel check (channel in ('whatsapp', 'sms')),
  constraint message_status  check (status in ('queued', 'sending', 'sent', 'delivered', 'failed', 'not_sent')),
  constraint message_reason  check ((status = 'not_sent') = (not_sent_reason is not null)),
  constraint message_phone   check (to_phone ~ '^\+234[0-9]{10}$')
);
create index message_queue on public.message (next_attempt_at) where status in ('queued', 'sending');
create index message_by_school on public.message (school_id, created_at desc);
create index message_by_student on public.message (student_id, created_at desc);
-- One absence alert per parent per student per day (its SMS fallback, if any, is the same alert).
create unique index message_one_absence on public.message (student_id, guardian_id, day)
  where kind = 'absence' and fallback_of is null;

-- ---------- Password reset codes by SMS (DECISIONS, Stage 2: moved to Stage 7) ----------
create table public.password_reset_code (
  id          uuid primary key default gen_random_uuid(),
  school_id   uuid not null references platform.schools (id),
  user_id     uuid not null references auth.users (id),
  code_hash   text not null,                            -- never the code itself
  expires_at  timestamptz not null,
  tries       int not null default 0,
  used_at     timestamptz,
  created_at  timestamptz not null default now()
);
create index password_reset_code_by_user on public.password_reset_code (user_id, created_at desc);

-- ---------- Who may read what ----------
alter table public.message_template    enable row level security;
alter table public.message             enable row level security;
alter table public.password_reset_code enable row level security;

create policy message_template_read on public.message_template for select to authenticated
  using (school_id = public.my_school_id() and public.is_school_admin());
-- Admins see their school's messages (never password codes). A parent sees their own.
create policy message_read on public.message for select to authenticated
  using (school_id = public.my_school_id() and kind <> 'password_code' and (
    public.is_school_admin() or guardian_id = (public.my_membership()).guardian_id));
-- Codes are only ever read by the server functions below; nobody reads them directly.
create policy password_reset_code_none on public.password_reset_code for select to authenticated
  using (school_id = public.my_school_id() and false);

revoke all on public.message_template, public.message, public.password_reset_code from anon;
revoke insert, update, delete, truncate on public.message_template, public.message, public.password_reset_code
  from authenticated;

-- Messages are never deleted: the log must answer "did my message go?" (FR-6.8).
create function platform.message_guard() returns trigger
language plpgsql set search_path = '' as $$
begin
  raise exception 'Messages are never deleted.' using errcode = 'insufficient_privilege';
end $$;
create trigger message_guarded before delete on public.message
  for each row execute function platform.message_guard();

-- ---------- Filling in a message ----------

-- "7:52 am", as parents in Lagos read the time.
create function platform.clock(p_at timestamptz, p_timezone text) returns text
language sql immutable set search_path = '' as $$
  select lower(to_char(p_at at time zone p_timezone, 'FMHH12:MI am'))
$$;

create function platform.fill_template(p_body text, p_school text, p_first_name text, p_time text, p_class text)
returns text
language sql immutable set search_path = '' as $$
  select replace(replace(replace(replace(p_body,
    '{school}', coalesce(p_school, '')),
    '{first_name}', coalesce(p_first_name, '')),
    '{time}', coalesce(p_time, '')),
    '{class}', coalesce(p_class, ''))
$$;

create function platform.template_for(p_school_id uuid, p_kind text) returns text
language sql stable security definer set search_path = '' as $$
  select coalesce((select t.body from public.message_template t where t.school_id = p_school_id and t.kind = p_kind),
                  platform.default_template(p_kind))
$$;

-- Queues one message per parent of the student, or records why it wasn't sent.
create function platform.queue_for_student(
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
    values (p_school_id, g.id, p_student_id, p_event_id, p_kind, 'whatsapp', g.phone, v_body,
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

-- The gate's slot (Stage 6), now filled: the scan's messages go into the queue in the same step.
create or replace function platform.queue_parent_messages(p_event_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  e public.attendance_event;
begin
  select * into e from public.attendance_event where id = p_event_id;
  perform platform.queue_for_student(e.school_id, e.student_id,
    case
      when e.kind = 'in' and e.is_late then 'check_in_late'
      when e.kind = 'in' then 'check_in'
      when e.left_early then 'check_out_early'
      else 'check_out' end,
    e.id, e.at);
end $$;

-- ---------- The sender (server secret key only) ----------

-- Takes up to p_limit messages that are due, marking them as being sent. A message stuck
-- "sending" for 5 minutes (the sender stopped half-way) is taken again.
create function public.messages_claim(p_limit int default 20)
returns table (id uuid, channel text, to_phone text, body text, attempts int)
language sql security definer set search_path = '' as $$
  update public.message m set status = 'sending', attempts = m.attempts + 1, next_attempt_at = now() + interval '5 minutes'
  where m.id in (
    select x.id from public.message x
    where (x.status = 'queued' and x.next_attempt_at <= now())
       or (x.status = 'sending' and x.next_attempt_at <= now())
    order by x.created_at
    limit greatest(1, least(p_limit, 100))
    for update skip locked)
  returning m.id, m.channel, m.to_phone, m.body, m.attempts
$$;

-- What happened when a message was sent. A failed WhatsApp message is tried 3 times in all,
-- a little later each time; then an SMS takes its place (FR-6.4). p_retry_seconds sets the
-- first wait (tests use 0).
create function public.message_result(p_id uuid, p_ok boolean, p_provider_ref text, p_error text,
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
  elsif m.attempts < 3 then
    update public.message set status = 'queued', error = p_error,
      next_attempt_at = now() + make_interval(secs => greatest(0, p_retry_seconds) * m.attempts * m.attempts)
     where id = p_id;
  else
    update public.message set status = 'failed', error = p_error where id = p_id;
    if m.channel = 'whatsapp' then
      insert into public.message (school_id, guardian_id, student_id, event_id, kind, channel, to_phone, body, day,
                                  fallback_of)
      values (m.school_id, m.guardian_id, m.student_id, m.event_id, m.kind, 'sms', m.to_phone, m.body, m.day, m.id)
      on conflict do nothing;
    end if;
  end if;
end $$;

-- The phone confirmed it arrived.
create function public.message_delivered(p_id uuid) returns void
language sql security definer set search_path = '' as $$
  update public.message set status = 'delivered', delivered_at = now() where id = p_id and status = 'sent'
$$;

-- ---------- What admins call ----------

-- Absence alerts (FR-6.3): one per parent of each student at school who hasn't arrived today
-- and hasn't had one today. Safety alerts: the parent's choices don't apply, consent does.
create function public.absence_alerts_send() returns int
language plpgsql security definer set search_path = '' as $$
declare
  v_me public.school_member := platform.require_admin();
  v_school platform.schools;
  v_today date;
  v_students int := 0;
  s record;
begin
  select * into v_school from platform.schools where id = v_me.school_id;
  v_today := (now() at time zone v_school.timezone)::date;
  for s in
    select st.id from public.student st
    where st.school_id = v_me.school_id and st.status = 'active'
      and not exists (select 1 from platform.gate_entries_today(v_me.school_id, st.id))
      and not exists (select 1 from public.message m where m.student_id = st.id and m.kind = 'absence' and m.day = v_today)
      and exists (select 1 from public.student_guardian sg where sg.student_id = st.id)
  loop
    perform platform.queue_for_student(v_me.school_id, s.id, 'absence', null, now());
    v_students := v_students + 1;
  end loop;
  perform platform.record_log(v_me.school_id, 'absence_alerts_sent', null, jsonb_build_object('count', v_students));
  return v_students;
end $$;

-- How many students would get an absence alert now (for the button).
create function public.absence_alerts_due() returns int
language sql stable security definer set search_path = '' as $$
  with me as (select school_id from platform.require_admin()),
  sc as (select s.* from platform.schools s, me where s.id = me.school_id)
  select count(*)::int from public.student st, me, sc
  where st.school_id = me.school_id and st.status = 'active'
    and not exists (select 1 from platform.gate_entries_today(me.school_id, st.id))
    and not exists (select 1 from public.message m where m.student_id = st.id and m.kind = 'absence'
                      and m.day = (now() at time zone sc.timezone)::date)
    and exists (select 1 from public.student_guardian sg where sg.student_id = st.id)
$$;

-- The wording in use, the school's own or Wardwise's.
create function public.message_templates()
returns table (kind text, body text, is_default boolean)
language sql stable security definer set search_path = '' as $$
  select k.kind, coalesce(t.body, platform.default_template(k.kind)), t.body is null
  from unnest(array['check_in', 'check_in_late', 'check_out', 'check_out_early', 'absence']) with ordinality k(kind, n)
  cross join (select school_id from platform.require_admin()) me
  left join public.message_template t on t.school_id = me.school_id and t.kind = k.kind
  order by k.n
$$;

-- Changes one template; an empty body goes back to Wardwise's wording. Logged.
create function public.message_template_set(p_kind text, p_body text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_me public.school_member := platform.require_admin();
  v_body text := nullif(btrim(coalesce(p_body, '')), '');
begin
  if platform.default_template(p_kind) is null then
    raise exception 'Unknown message.' using errcode = 'check_violation';
  end if;
  if v_body is not null and length(v_body) not between 10 and 300 then
    raise exception 'A message must be 10 to 300 characters long.' using errcode = 'check_violation';
  end if;
  if v_body is not null and position('{first_name}' in v_body) = 0 then
    raise exception 'Keep {first_name} in the message, so parents know which child it is about.' using errcode = 'check_violation';
  end if;
  if v_body is null then
    delete from public.message_template where school_id = v_me.school_id and kind = p_kind;
  else
    insert into public.message_template (school_id, kind, body, updated_by)
    values (v_me.school_id, p_kind, v_body, v_me.user_id)
    on conflict (school_id, kind) do update set body = excluded.body, updated_at = now(), updated_by = excluded.updated_by;
  end if;
  perform platform.record_log(v_me.school_id, 'message_template_changed', p_kind, jsonb_build_object('kind', p_kind));
end $$;

-- Message log with search (FR-6.8): by student, parent or phone, and status.
create function public.messages_find(p_query text, p_status text, p_limit int default 100)
returns table (id uuid, created_at timestamptz, kind text, channel text, to_phone text, body text, status text,
               not_sent_reason text, attempts int, error text, fallback_of uuid, sent_at timestamptz,
               delivered_at timestamptz, student_id uuid, student_name text, guardian_id uuid, guardian_name text)
language sql stable security definer set search_path = '' as $$
  with me as (select school_id from platform.require_admin())
  select m.id, m.created_at, m.kind, m.channel, m.to_phone, m.body, m.status, m.not_sent_reason, m.attempts,
         m.error, m.fallback_of, m.sent_at, m.delivered_at, m.student_id, s.full_name, m.guardian_id, g.full_name
  from public.message m
  cross join me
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

-- This month's messages against the school's budget (FR-6.9). Messages not sent, and
-- password codes, don't count. Warnings at 80% and 100%; sending carries on.
create function public.message_budget_status()
returns table (used int, budget int, level text)
language sql stable security definer set search_path = '' as $$
  with me as (select school_id from platform.require_admin()),
  sc as (select s.* from platform.schools s, me where s.id = me.school_id),
  n as (
    select count(*)::int as used from public.message m, me, sc
    where m.school_id = me.school_id and m.status <> 'not_sent' and m.kind <> 'password_code'
      and date_trunc('month', m.created_at at time zone sc.timezone) = date_trunc('month', now() at time zone sc.timezone))
  select n.used, sc.monthly_message_budget,
         case when sc.monthly_message_budget is null then 'none'
              when n.used >= sc.monthly_message_budget then 'reached'
              when n.used >= sc.monthly_message_budget * 0.8 then 'near'
              else 'ok' end
  from n, sc
$$;

create function public.message_budget_set(p_budget int) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_me public.school_member := platform.require_admin();
begin
  if p_budget is not null and p_budget not between 1 and 1000000 then
    raise exception 'Enter a monthly limit from 1 to 1,000,000, or leave it empty.' using errcode = 'check_violation';
  end if;
  update platform.schools set monthly_message_budget = p_budget, updated_at = now() where id = v_me.school_id;
  perform platform.record_log(v_me.school_id, 'message_budget_changed', null, jsonb_build_object('budget', p_budget));
end $$;

-- ---------- Password reset by SMS code (server secret key only) ----------

-- Makes a 6-digit code for an active account at this school with this phone number and
-- queues it as an SMS. Returns nothing either way, so nobody can learn who has an account.
-- At most 3 codes an hour per account.
create function public.phone_reset_request(p_subdomain text, p_phone text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_school platform.schools;
  v_member public.school_member;
  v_code text;
begin
  select * into v_school from platform.schools where subdomain = p_subdomain and status = 'active';
  if v_school.id is null then return; end if;
  select * into v_member from public.school_member
   where school_id = v_school.id and phone = public.normalise_phone(p_phone) and status = 'active';
  if v_member.user_id is null then return; end if;
  if (select count(*) from public.password_reset_code
      where user_id = v_member.user_id and created_at > now() - interval '1 hour') >= 3 then
    return;
  end if;
  v_code := lpad((('x' || encode(extensions.gen_random_bytes(4), 'hex'))::bit(32)::bigint % 1000000)::text, 6, '0');
  insert into public.password_reset_code (school_id, user_id, code_hash, expires_at)
  values (v_school.id, v_member.user_id, extensions.crypt(v_code, extensions.gen_salt('bf')), now() + interval '10 minutes');
  insert into public.message (school_id, kind, channel, to_phone, body, day)
  values (v_school.id, 'password_code', 'sms', v_member.phone,
          'Wardwise: your code is ' || v_code || '. It works for 10 minutes. Never share it.',
          (now() at time zone v_school.timezone)::date);
end $$;

-- Checks a code. Returns the account to give a new password to, or nothing. Each code can be
-- tried 5 times and used once.
create function public.phone_reset_verify(p_subdomain text, p_phone text, p_code text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_school uuid := (select id from platform.schools where subdomain = p_subdomain and status = 'active');
  v_member public.school_member;
  c public.password_reset_code;
begin
  select * into v_member from public.school_member
   where school_id = v_school and phone = public.normalise_phone(p_phone) and status = 'active';
  if v_member.user_id is null then return null; end if;
  select * into c from public.password_reset_code
   where user_id = v_member.user_id and used_at is null and expires_at > now()
   order by created_at desc limit 1 for update;
  if c.id is null or c.tries >= 5 then return null; end if;
  if c.code_hash <> extensions.crypt(btrim(coalesce(p_code, '')), c.code_hash) then
    update public.password_reset_code set tries = tries + 1 where id = c.id;
    return null;
  end if;
  update public.password_reset_code set used_at = now() where id = c.id;
  insert into public.audit_log (school_id, actor_id, actor_name, action, target_name, details)
  values (v_school, v_member.user_id, v_member.full_name, 'password_reset_by_sms', v_member.full_name, '{}');
  return v_member.user_id;
end $$;

-- ---------- Who may call what ----------

revoke all on function platform.default_template(text) from public, anon, authenticated;
revoke all on function platform.message_guard() from public, anon, authenticated;
revoke all on function platform.clock(timestamptz, text) from public, anon, authenticated;
revoke all on function platform.fill_template(text, text, text, text, text) from public, anon, authenticated;
revoke all on function platform.template_for(uuid, text) from public, anon, authenticated;
revoke all on function platform.queue_for_student(uuid, uuid, text, uuid, timestamptz) from public, anon, authenticated;
revoke all on function platform.queue_parent_messages(uuid) from public, anon, authenticated;

revoke all on function public.messages_claim(int) from public, anon, authenticated;
revoke all on function public.message_result(uuid, boolean, text, text, int) from public, anon, authenticated;
revoke all on function public.message_delivered(uuid) from public, anon, authenticated;
revoke all on function public.phone_reset_request(text, text) from public, anon, authenticated;
revoke all on function public.phone_reset_verify(text, text, text) from public, anon, authenticated;
grant execute on function public.messages_claim(int) to service_role;
grant execute on function public.message_result(uuid, boolean, text, text, int) to service_role;
grant execute on function public.message_delivered(uuid) to service_role;
grant execute on function public.phone_reset_request(text, text) to service_role;
grant execute on function public.phone_reset_verify(text, text, text) to service_role;

revoke all on function public.absence_alerts_send() from public, anon;
revoke all on function public.absence_alerts_due() from public, anon;
revoke all on function public.message_templates() from public, anon;
revoke all on function public.message_template_set(text, text) from public, anon;
revoke all on function public.messages_find(text, text, int) from public, anon;
revoke all on function public.message_budget_status() from public, anon;
revoke all on function public.message_budget_set(int) from public, anon;
grant execute on function public.absence_alerts_send() to authenticated;
grant execute on function public.absence_alerts_due() to authenticated;
grant execute on function public.message_templates() to authenticated;
grant execute on function public.message_template_set(text, text) to authenticated;
grant execute on function public.messages_find(text, text, int) to authenticated;
grant execute on function public.message_budget_status() to authenticated;
grant execute on function public.message_budget_set(int) to authenticated;
