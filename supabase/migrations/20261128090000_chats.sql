-- Step 7 (Stage 10c-7, owner 25 and 27 November 2026): parent messages, called "Chats".
--
-- * A parent writes to their child's class teacher, their child's subject teachers (step 6) and
--   the proprietor or school admins; a teacher writes to the parents of children they teach or lead.
-- * One chat per parent family (guardian) and staff member; text only, up to 2,000 characters.
-- * Only the two sides read a chat. The proprietor and admins may open any chat to keep children
--   safe, but only through chat_open_as_school(), which logs every opening (owner's answer).
-- * When staff write, the parent gets a push alert (no SMS), from the existing message queue.
--   The alert never contains the words, only who wrote.

-- ---------- Tables ----------

create table public.chat (
  id           uuid primary key default gen_random_uuid(),
  school_id    uuid not null references platform.schools (id) on delete cascade,
  guardian_id  uuid not null,
  staff_id     uuid not null,
  created_at   timestamptz not null default clock_timestamp(),
  last_at      timestamptz not null default clock_timestamp(),
  unique (school_id, id),
  unique (guardian_id, staff_id),
  foreign key (school_id, guardian_id) references public.guardian (school_id, id) on delete cascade,
  foreign key (school_id, staff_id) references public.school_member (school_id, user_id) on delete cascade
);
create index chat_by_staff on public.chat (staff_id, last_at desc);
create index chat_by_guardian on public.chat (guardian_id, last_at desc);

create table public.chat_message (
  id          uuid primary key default gen_random_uuid(),
  school_id   uuid not null references platform.schools (id) on delete cascade,
  chat_id     uuid not null,
  sender_id   uuid not null references auth.users (id),
  body        text not null,
  created_at  timestamptz not null default clock_timestamp(),
  foreign key (school_id, chat_id) references public.chat (school_id, id) on delete cascade,
  constraint chat_message_length check (char_length(btrim(body)) between 1 and 2000)
);
create index chat_message_by_chat on public.chat_message (chat_id, created_at);
create index chat_message_by_sender on public.chat_message (sender_id, created_at desc);

create table public.chat_read (
  school_id  uuid not null references platform.schools (id) on delete cascade,
  chat_id    uuid not null,
  user_id    uuid not null references auth.users (id) on delete cascade,
  read_at    timestamptz not null default clock_timestamp(),
  primary key (chat_id, user_id),
  foreign key (school_id, chat_id) references public.chat (school_id, id) on delete cascade
);

-- ---------- Who is on which side ----------

-- Am I one of the two sides of this chat? (The parent side is every parent account of that family.)
create function public.is_chat_side(p_chat uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.chat c, public.my_membership() m
    where c.id = p_chat and c.school_id = m.school_id
      and (c.staff_id = m.user_id or (m.role = 'parent' and c.guardian_id = m.guardian_id)))
$$;

alter table public.chat enable row level security;
alter table public.chat_message enable row level security;
alter table public.chat_read enable row level security;

create policy chat_read_sides on public.chat for select to authenticated
  using (school_id = public.my_school_id() and public.is_chat_side(id));
create policy chat_message_read_sides on public.chat_message for select to authenticated
  using (school_id = public.my_school_id() and public.is_chat_side(chat_id));
create policy chat_read_own on public.chat_read for select to authenticated
  using (school_id = public.my_school_id() and user_id = auth.uid());

-- ---------- Who may write to whom ----------

-- Every family and staff member at a school who may chat, with why. Current school year only.
create function platform.chat_links(p_school uuid)
returns table (guardian_id uuid, staff_id uuid, reason text, student_name text, class_label text, relationship text)
language sql stable security definer set search_path = '' as $$
  with kids as (
    select sg.guardian_id, sg.relationship, s.full_name, k.id as class_id, k.class_teacher_id,
           public.class_label(k.level, k.arm) as label
    from public.student_guardian sg
    join public.student s on s.id = sg.student_id and s.status = 'active'
    join public.class k on k.id = s.class_id
    join public.academic_year y on y.id = k.academic_year_id and y.is_current
    where sg.school_id = p_school
  )
  select kids.guardian_id, kids.class_teacher_id, 'class teacher', kids.full_name, kids.label, kids.relationship
    from kids where kids.class_teacher_id is not null
  union all
  select kids.guardian_id, t.teacher_id, x.name, kids.full_name, kids.label, kids.relationship
    from kids
    join public.teaching t on t.class_id = kids.class_id
    join public.subject x on x.id = t.subject_id
$$;

create function platform.chat_allowed(p_school uuid, p_guardian uuid, p_staff uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
      select 1 from public.school_member m
      where m.user_id = p_staff and m.school_id = p_school and m.status = 'active'
        and m.role in ('proprietor', 'school_admin'))
    or exists (
      select 1 from platform.chat_links(p_school) l
      join public.school_member m on m.user_id = l.staff_id and m.status = 'active'
      where l.guardian_id = p_guardian and l.staff_id = p_staff)
$$;

-- Who I may write to: for a parent, staff (with "Mathematics, Ifeoma (JSS 1A)"); for staff,
-- families (with "mother of Ifeoma, JSS 1A"). The proprietor and admins may write to any family.
create function public.chat_contacts()
returns table (id uuid, name text, reason text, is_office boolean)
language plpgsql stable security definer set search_path = '' as $$
declare
  v_me public.school_member := public.my_membership();
begin
  if v_me.user_id is null then return; end if;
  if v_me.role = 'parent' then
    return query
      select m.user_id, m.full_name,
             string_agg(distinct l.reason || ', ' || split_part(l.student_name, ' ', 1) || ' (' || l.class_label || ')', '; '),
             false
      from platform.chat_links(v_me.school_id) l
      join public.school_member m on m.user_id = l.staff_id and m.status = 'active'
      where l.guardian_id = v_me.guardian_id
      group by m.user_id, m.full_name
      union all
      select m.user_id, m.full_name, case m.role when 'proprietor' then 'proprietor' else 'school office' end, true
      from public.school_member m
      where m.school_id = v_me.school_id and m.status = 'active' and m.role in ('proprietor', 'school_admin')
      order by 4 desc, 2;
  elsif v_me.role in ('proprietor', 'school_admin') then
    return query
      select g.id, g.full_name,
             coalesce(string_agg(distinct sg.relationship || ' of ' || split_part(s.full_name, ' ', 1), ', '), 'parent'),
             false
      from public.guardian g
      left join public.student_guardian sg on sg.guardian_id = g.id
      left join public.student s on s.id = sg.student_id and s.status = 'active'
      where g.school_id = v_me.school_id
      group by g.id, g.full_name
      order by 2;
  elsif v_me.role = 'teacher' then
    return query
      select g.id, g.full_name,
             string_agg(distinct l.relationship || ' of ' || split_part(l.student_name, ' ', 1) || ', ' || l.class_label, '; '),
             false
      from platform.chat_links(v_me.school_id) l
      join public.guardian g on g.id = l.guardian_id
      where l.staff_id = v_me.user_id
      group by g.id, g.full_name
      order by 2;
  end if;
end $$;

-- Finds or starts the chat with someone I may write to (a staff member for a parent; a family for staff).
create function public.chat_start(p_other uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_me public.school_member := public.my_membership();
  v_guardian uuid;
  v_staff uuid;
  v_id uuid;
begin
  if v_me.user_id is null or v_me.role in ('student', 'gate_officer') then
    raise exception 'Chats are for parents and teachers.' using errcode = 'insufficient_privilege';
  end if;
  if v_me.role = 'parent' then
    v_guardian := v_me.guardian_id;
    v_staff := p_other;
  else
    v_guardian := p_other;
    v_staff := v_me.user_id;
  end if;
  if v_guardian is null or not exists (select 1 from public.guardian where id = v_guardian and school_id = v_me.school_id)
     or not platform.chat_allowed(v_me.school_id, v_guardian, v_staff) then
    raise exception 'You can''t start a chat with this person.' using errcode = 'insufficient_privilege';
  end if;
  insert into public.chat (school_id, guardian_id, staff_id) values (v_me.school_id, v_guardian, v_staff)
  on conflict (guardian_id, staff_id) do nothing
  returning id into v_id;
  if v_id is null then
    select id into v_id from public.chat where guardian_id = v_guardian and staff_id = v_staff;
  end if;
  return v_id;
end $$;

-- Sends a message. When staff write, the family's phones get a push alert (who wrote, never the words).
create function public.chat_send(p_chat uuid, p_body text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_me public.school_member := public.my_membership();
  v_chat public.chat;
  v_body text := btrim(coalesce(p_body, ''));
  v_id uuid;
  v_school platform.schools;
  v_guardian public.guardian;
begin
  select * into v_chat from public.chat where id = p_chat and school_id = v_me.school_id;
  if v_chat.id is null or not public.is_chat_side(p_chat) then
    raise exception 'Chat not found.' using errcode = 'no_data_found';
  end if;
  if char_length(v_body) not between 1 and 2000 then
    raise exception 'Write a message (up to 2,000 letters).' using errcode = 'check_violation';
  end if;
  if (select count(*) from public.chat_message where sender_id = v_me.user_id
        and created_at > clock_timestamp() - interval '10 minutes') >= 30 then
    raise exception 'That''s a lot of messages at once. Wait a few minutes, then send again.' using errcode = 'check_violation';
  end if;
  insert into public.chat_message (school_id, chat_id, sender_id, body)
  values (v_chat.school_id, v_chat.id, v_me.user_id, v_body) returning id into v_id;
  update public.chat set last_at = clock_timestamp() where id = v_chat.id;
  insert into public.chat_read (school_id, chat_id, user_id) values (v_chat.school_id, v_chat.id, v_me.user_id)
  on conflict (chat_id, user_id) do update set read_at = clock_timestamp();

  -- Staff wrote: a push to the family's phones with alerts on (consent recorded), never an SMS.
  if v_me.user_id = v_chat.staff_id then
    select * into v_guardian from public.guardian where id = v_chat.guardian_id;
    if v_guardian.consent_on is not null and exists (select 1 from public.push_device d where d.guardian_id = v_guardian.id) then
      select * into v_school from platform.schools where id = v_chat.school_id;
      insert into public.message (school_id, guardian_id, kind, channel, to_phone, body, day)
      values (v_chat.school_id, v_guardian.id, 'chat_reply', 'push', v_guardian.phone,
              v_school.short_name || ': New message from ' || v_me.full_name || '. Open Wardwise to read it.',
              (now() at time zone v_school.timezone)::date);
    end if;
  end if;
  return v_id;
end $$;

create function public.chat_mark_read(p_chat uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_me public.school_member := public.my_membership();
begin
  if not public.is_chat_side(p_chat) then return; end if;
  insert into public.chat_read (school_id, chat_id, user_id) values (v_me.school_id, p_chat, v_me.user_id)
  on conflict (chat_id, user_id) do update set read_at = clock_timestamp();
end $$;

-- My chats, newest first: the other side, the last line, and how many are new to me.
create function public.chat_list()
returns table (id uuid, other_name text, other_detail text, last_body text, last_mine boolean, last_at timestamptz, unread int)
language sql stable security definer set search_path = '' as $$
  with me as (select * from public.my_membership())
  select c.id,
         case when c.staff_id = me.user_id then g.full_name else m.full_name end,
         case when c.staff_id = me.user_id then 'Parent'
              when m.role = 'proprietor' then 'Proprietor'
              when m.role = 'school_admin' then 'School office'
              else 'Teacher' end,
         last.body, last.sender_id = me.user_id, c.last_at,
         (select count(*)::int from public.chat_message x
           where x.chat_id = c.id and x.sender_id <> me.user_id
             and x.created_at > coalesce((select r.read_at from public.chat_read r where r.chat_id = c.id and r.user_id = me.user_id), '-infinity'))
  from public.chat c
  cross join me
  join public.guardian g on g.id = c.guardian_id
  join public.school_member m on m.user_id = c.staff_id
  left join lateral (select x.body, x.sender_id from public.chat_message x where x.chat_id = c.id
                     order by x.created_at desc limit 1) last on true
  where c.school_id = me.school_id
    and (c.staff_id = me.user_id or (me.role = 'parent' and c.guardian_id = me.guardian_id))
  order by c.last_at desc
$$;

create function public.chat_unread_count() returns int
language sql stable security definer set search_path = '' as $$
  select coalesce(sum(unread), 0)::int from public.chat_list()
$$;

-- ---------- The school's view (proprietor and admins), to keep children safe ----------

-- Who is talking to whom, without the words. Nothing is logged here: no message is shown.
create function public.chat_oversight_list()
returns table (id uuid, guardian_name text, staff_name text, staff_role public.school_role, messages int, last_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select c.id, g.full_name, m.full_name, m.role, (select count(*)::int from public.chat_message x where x.chat_id = c.id), c.last_at
  from public.chat c
  join public.guardian g on g.id = c.guardian_id
  join public.school_member m on m.user_id = c.staff_id
  where c.school_id = (platform.require_people_manager()).school_id
  order by c.last_at desc
$$;

-- Reading someone else's chat as the school: logged every time (CLAUDE.md rule 4).
create function public.chat_open_as_school(p_chat uuid)
returns table (id uuid, sender_id uuid, sender_name text, body text, created_at timestamptz)
language plpgsql security definer set search_path = '' as $$
declare
  v_me public.school_member := platform.require_people_manager();
  v_chat public.chat;
  v_guardian text;
begin
  select * into v_chat from public.chat where chat.id = p_chat and school_id = v_me.school_id;
  if v_chat.id is null then raise exception 'Chat not found.' using errcode = 'no_data_found'; end if;
  select full_name into v_guardian from public.guardian where guardian.id = v_chat.guardian_id;
  perform platform.school_log(v_me.school_id, 'chat_viewed', v_chat.staff_id, jsonb_build_object('guardian', v_guardian));
  return query
    select x.id, x.sender_id, coalesce(m.full_name, v_guardian), x.body, x.created_at
    from public.chat_message x
    left join public.school_member m on m.user_id = x.sender_id and m.role <> 'parent'
    where x.chat_id = v_chat.id
    order by x.created_at;
end $$;

-- ---------- The message queue: chat alerts are push only ----------

alter table public.message drop constraint message_kind;
alter table public.message add constraint message_kind
  check (kind in ('check_in', 'check_in_late', 'check_out', 'check_out_early', 'absence', 'password_code', 'test_alert', 'chat_reply'));

-- As before (20261126090000_push.sql), plus: a chat alert, like a test alert, never becomes an SMS.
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
    if m.channel in ('push', 'whatsapp') and m.kind not in ('test_alert', 'chat_reply') then
      insert into public.message (school_id, guardian_id, student_id, event_id, kind, channel, to_phone, body, day,
                                  fallback_of)
      values (m.school_id, m.guardian_id, m.student_id, m.event_id, m.kind, 'sms', m.to_phone, m.body, m.day, m.id)
      on conflict do nothing;
    end if;
  end if;
end $$;

-- ---------- Rights (written out, as in 20261124090000_explicit_grants.sql) ----------

revoke all on public.chat, public.chat_message, public.chat_read from anon;
revoke insert, update, delete, truncate, references, trigger on public.chat, public.chat_message, public.chat_read from authenticated;
grant select on public.chat, public.chat_message, public.chat_read to authenticated;
grant all on public.chat, public.chat_message, public.chat_read to service_role;

revoke all on function platform.chat_links(uuid) from public, anon, authenticated;
revoke all on function platform.chat_allowed(uuid, uuid, uuid) from public, anon, authenticated;

revoke all on function public.is_chat_side(uuid) from public, anon, authenticated, service_role;
revoke all on function public.chat_contacts() from public, anon, authenticated, service_role;
revoke all on function public.chat_start(uuid) from public, anon, authenticated, service_role;
revoke all on function public.chat_send(uuid, text) from public, anon, authenticated, service_role;
revoke all on function public.chat_mark_read(uuid) from public, anon, authenticated, service_role;
revoke all on function public.chat_list() from public, anon, authenticated, service_role;
revoke all on function public.chat_unread_count() from public, anon, authenticated, service_role;
revoke all on function public.chat_oversight_list() from public, anon, authenticated, service_role;
revoke all on function public.chat_open_as_school(uuid) from public, anon, authenticated, service_role;

grant execute on function public.is_chat_side(uuid) to authenticated, service_role;
grant execute on function public.chat_contacts() to authenticated, service_role;
grant execute on function public.chat_start(uuid) to authenticated, service_role;
grant execute on function public.chat_send(uuid, text) to authenticated, service_role;
grant execute on function public.chat_mark_read(uuid) to authenticated, service_role;
grant execute on function public.chat_list() to authenticated, service_role;
grant execute on function public.chat_unread_count() to authenticated, service_role;
grant execute on function public.chat_oversight_list() to authenticated, service_role;
grant execute on function public.chat_open_as_school(uuid) to authenticated, service_role;
