-- Stage 6: gate check-in and check-out (PRD 6.5, section 8; CLAUDE.md "gate rule inside the database").
--
-- One function decides every scan: unknown card, blocked card, student not at school, duplicate,
-- already left (confirm re-entry), check-in or check-out, and late. The screen only shows the
-- answer. Another school's card is "not recognised", exactly like a made-up code, so the gate
-- never reveals that the card exists elsewhere (DECISIONS v1.2 item 6).
--
-- Gate records are never changed or deleted. A wrong entry is fixed by a correction that points
-- at it (FR-5.13). Gate officers can't read any table directly: they work only through the
-- gate_* functions, which give them a student's name, class and photo, and nothing else.

-- ---------- Day passes (FR-4.5): a one-day code for a student who forgot their card ----------

create table public.day_pass (
  id          uuid primary key default gen_random_uuid(),
  school_id   uuid not null,
  student_id  uuid not null,
  token       text not null,
  valid_on    date not null,                           -- works on this school day only
  issued_at   timestamptz not null default now(),
  issued_by   uuid references auth.users (id),
  foreign key (school_id, student_id) references public.student (school_id, id),
  constraint day_pass_unique  unique (token),
  constraint day_pass_format  check (token ~ '^[ABCDEFGHJKMNPQRSTUVWXYZ23456789]{24}$')
);
create index day_pass_by_student on public.day_pass (student_id, valid_on);

-- ---------- What happened at the gate (FR-5.8) ----------

create table public.attendance_event (
  id              uuid primary key default gen_random_uuid(),
  school_id       uuid not null,
  student_id      uuid not null,
  kind            text not null,                       -- 'in' or 'out'
  at              timestamptz not null default now(),
  method          text not null,                       -- 'camera', 'scanner' or 'manual'
  gate            text not null,
  officer_id      uuid references auth.users (id),
  officer_name    text,
  card_id         uuid references public.card_token (id),
  day_pass_id     uuid references public.day_pass (id),
  manual_reason   text,                                -- 'forgot_card', 'damaged_card' or 'other'
  manual_note     text,
  is_late         boolean not null default false,
  left_early      boolean not null default false,      -- out before the school's closing time
  reentry         boolean not null default false,      -- back in after leaving, confirmed by the officer
  foreign key (school_id, student_id) references public.student (school_id, id),
  constraint attendance_kind    check (kind in ('in', 'out')),
  constraint attendance_method  check (method in ('camera', 'scanner', 'manual')),
  constraint attendance_gate    check (length(btrim(gate)) between 1 and 40),
  -- A manual entry always has a reason; "other" always has a note (FR-5.7, section 8).
  constraint attendance_manual  check ((method = 'manual') = (manual_reason is not null)),
  constraint attendance_reason  check (manual_reason in ('forgot_card', 'damaged_card', 'other')),
  constraint attendance_note    check (manual_reason <> 'other' or length(btrim(manual_note)) between 3 and 200),
  constraint attendance_scanned check (method = 'manual' or card_id is not null or day_pass_id is not null)
);
create index attendance_by_student_day on public.attendance_event (student_id, at);
create index attendance_by_school_day on public.attendance_event (school_id, at);

-- A wrong entry is cancelled by a correction pointing at it (FR-5.13). One per entry.
create table public.attendance_correction (
  id          uuid primary key default gen_random_uuid(),
  school_id   uuid not null,
  event_id    uuid not null references public.attendance_event (id),
  reason      text not null,
  by_id       uuid references auth.users (id),
  by_name     text,
  at          timestamptz not null default now(),
  constraint attendance_correction_once    unique (event_id),
  constraint attendance_correction_reason  check (length(btrim(reason)) between 3 and 200)
);

-- Early dismissal (FR-5.11): the office clears a student to leave before closing time today.
create table public.early_dismissal (
  id          uuid primary key default gen_random_uuid(),
  school_id   uuid not null,
  student_id  uuid not null,
  day         date not null,
  reason      text not null,
  by_id       uuid references auth.users (id),
  by_name     text,
  at          timestamptz not null default now(),
  foreign key (school_id, student_id) references public.student (school_id, id),
  constraint early_dismissal_once    unique (student_id, day),
  constraint early_dismissal_reason  check (length(btrim(reason)) between 3 and 200)
);

-- Gate records and corrections are never changed or deleted.
create function platform.gate_records_guard() returns trigger
language plpgsql set search_path = '' as $$
begin
  raise exception 'Gate records are never changed or deleted. Fix a wrong entry with a correction.'
    using errcode = 'insufficient_privilege';
end $$;
create trigger attendance_event_guarded before update or delete on public.attendance_event
  for each row execute function platform.gate_records_guard();
create trigger attendance_correction_guarded before update or delete on public.attendance_correction
  for each row execute function platform.gate_records_guard();
create trigger day_pass_guarded before update or delete on public.day_pass
  for each row execute function platform.gate_records_guard();

-- ---------- Who may read what ----------

alter table public.day_pass              enable row level security;
alter table public.attendance_event      enable row level security;
alter table public.attendance_correction enable row level security;
alter table public.early_dismissal       enable row level security;

-- Admins see the whole school; teachers their class; parents their children; students themselves.
-- Gate officers have no rule here: they use the gate_* functions only.
create policy attendance_read on public.attendance_event for select to authenticated
  using (school_id = public.my_school_id() and (
    public.is_school_admin()
    or student_id = any (public.my_family_student_ids())
    or exists (select 1 from public.student s where s.id = student_id and s.class_id = any (public.my_class_ids()))));
create policy attendance_correction_read on public.attendance_correction for select to authenticated
  using (school_id = public.my_school_id() and public.is_school_admin());
create policy early_dismissal_read on public.early_dismissal for select to authenticated
  using (school_id = public.my_school_id() and public.is_school_admin());
create policy day_pass_admin_read on public.day_pass for select to authenticated
  using (school_id = public.my_school_id() and public.is_school_admin());

-- Nothing is written directly: only the functions below add rows.
revoke all on public.day_pass, public.attendance_event, public.attendance_correction, public.early_dismissal from anon;
revoke insert, update, delete, truncate
  on public.day_pass, public.attendance_event, public.attendance_correction, public.early_dismissal from authenticated;

-- ---------- Helpers ----------

-- The proprietor, school admins and gate officers may use the gate (PRD section 4).
create function platform.require_gate() returns public.school_member
language plpgsql stable security definer set search_path = '' as $$
declare
  v_me public.school_member := public.my_membership();
begin
  if v_me.user_id is null or v_me.role not in ('proprietor', 'school_admin', 'gate_officer') then
    raise exception 'Only gate officers, school admins and the proprietor can use the gate.'
      using errcode = 'insufficient_privilege';
  end if;
  return v_me;
end $$;

-- The school's clock: today's date and the time of day where the school is.
create function platform.school_today(p_school_id uuid) returns date
language sql stable security definer set search_path = '' as $$
  select (now() at time zone s.timezone)::date from platform.schools s where s.id = p_school_id
$$;

-- A student's gate entries today that haven't been corrected away, newest first.
create function platform.gate_entries_today(p_school_id uuid, p_student_id uuid)
returns setof public.attendance_event
language sql stable security definer set search_path = '' as $$
  select e.* from public.attendance_event e, platform.schools s
  where s.id = p_school_id and e.school_id = p_school_id and e.student_id = p_student_id
    and (e.at at time zone s.timezone)::date = (now() at time zone s.timezone)::date
    and not exists (select 1 from public.attendance_correction c where c.event_id = e.id)
  order by e.at desc
$$;

-- Where Stage 7 will queue the parents' messages. The scan never waits for sending, and
-- nothing is sent from this stage.
create function platform.queue_parent_messages(p_event_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  return;
end $$;

-- What the gate screen needs to show a student: never their admission number, parents or record.
create function platform.gate_student(p_student public.student) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'id', p_student.id,
    'name', p_student.full_name,
    'class', (select public.class_label(c.level, c.arm) from public.class c where c.id = p_student.class_id),
    'photo_path', p_student.photo_path)
$$;

-- The one decision (PRD 6.5 and section 8), shared by scans and manual entries.
-- Returns what the gate screen shows; 'state' is one of:
--   not_ready, not_recognised, card_disabled, pass_expired, not_active, duplicate,
--   confirm_reentry, checked_in, checked_out
create function platform.gate_decide(
  p_me public.school_member, p_student_id uuid, p_method text, p_gate text,
  p_card_id uuid, p_pass_id uuid, p_reason text, p_note text, p_confirm_reentry boolean)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_school platform.schools;
  v_student public.student;
  v_last public.attendance_event;
  v_local timestamp;
  v_kind text;
  v_late boolean := false;
  v_early boolean := false;
  v_cleared text;
  v_event uuid;
  v_gate text := coalesce(nullif(btrim(p_gate), ''), 'Main gate');
begin
  select * into v_school from platform.schools where id = p_me.school_id;
  v_local := now() at time zone v_school.timezone;
  select * into v_student from public.student where id = p_student_id and school_id = p_me.school_id;
  if v_student.id is null then
    return jsonb_build_object('state', 'not_recognised');
  end if;
  if v_student.status <> 'active' then
    return jsonb_build_object('state', 'not_active', 'student', platform.gate_student(v_student),
                              'status', v_student.status);
  end if;

  -- One decision at a time per student, so two lanes can't record the same student twice.
  perform pg_advisory_xact_lock(hashtextextended(v_student.id::text, 6));
  select * into v_last from platform.gate_entries_today(p_me.school_id, v_student.id) limit 1;

  -- The same student again within the school's window (30 seconds by default) is ignored (FR-5.6).
  if v_last.id is not null and now() - v_last.at < make_interval(secs => v_school.duplicate_window_seconds) then
    return jsonb_build_object('state', 'duplicate', 'student', platform.gate_student(v_student),
                              'last_kind', v_last.kind, 'last_at', v_last.at);
  end if;
  -- Back in after leaving: the officer must confirm (section 8).
  if v_last.kind = 'out' and not coalesce(p_confirm_reentry, false) then
    return jsonb_build_object('state', 'confirm_reentry', 'student', platform.gate_student(v_student),
                              'left_at', v_last.at);
  end if;

  v_kind := case when v_last.kind = 'in' then 'out' else 'in' end;
  -- Late only on the day's first arrival, after the school's late time (FR-5.4).
  v_late := v_kind = 'in' and v_last.id is null and v_local::time > v_school.late_after;
  if v_kind = 'out' and v_local::time < v_school.close_time then
    v_early := true;
    select d.reason into v_cleared from public.early_dismissal d
     where d.student_id = v_student.id and d.day = v_local::date;
  end if;

  insert into public.attendance_event (school_id, student_id, kind, method, gate, officer_id, officer_name,
    card_id, day_pass_id, manual_reason, manual_note, is_late, left_early, reentry)
  values (p_me.school_id, v_student.id, v_kind, p_method, v_gate, p_me.user_id, p_me.full_name,
    p_card_id, p_pass_id, p_reason, nullif(btrim(p_note), ''), v_late, v_early, coalesce(v_last.kind = 'out', false))
  returning id into v_event;

  perform platform.queue_parent_messages(v_event);
  if p_method = 'manual' then
    perform platform.record_log(p_me.school_id, 'gate_manual', v_student.full_name,
      jsonb_build_object('student_id', v_student.id, 'kind', v_kind, 'reason', p_reason, 'note', p_note, 'gate', v_gate));
  end if;
  if v_last.kind = 'out' then
    perform platform.record_log(p_me.school_id, 'gate_reentry', v_student.full_name,
      jsonb_build_object('student_id', v_student.id, 'gate', v_gate));
  end if;

  return jsonb_build_object(
    'state', case v_kind when 'in' then 'checked_in' else 'checked_out' end,
    'event_id', v_event, 'student', platform.gate_student(v_student), 'at', now(),
    'method', p_method, 'late', v_late, 'left_early', v_early,
    'cleared', v_cleared is not null, 'cleared_reason', v_cleared, 'reentry', coalesce(v_last.kind = 'out', false));
end $$;

-- ---------- What the gate screen calls ----------

-- Is the gate ready? It won't run until the school's times are set (DECISIONS, 23 October).
create function public.gate_status()
returns table (ready boolean, start_time time, late_after time, close_time time, duplicate_seconds int)
language sql stable security definer set search_path = '' as $$
  select s.start_time is not null and s.late_after is not null and s.close_time is not null,
         s.start_time, s.late_after, s.close_time, s.duplicate_window_seconds
  from platform.schools s where s.id = (platform.require_gate()).school_id
$$;

-- A scan from the camera or a handheld scanner.
create function public.gate_scan(p_code text, p_method text, p_gate text, p_confirm_reentry boolean default false)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_me public.school_member := platform.require_gate();
  v_code text := upper(regexp_replace(coalesce(p_code, ''), '\s', '', 'g'));
  v_card public.card_token;
  v_pass public.day_pass;
  v_student public.student;
begin
  if p_method not in ('camera', 'scanner') then
    raise exception 'Scans come from the camera or a scanner.' using errcode = 'check_violation';
  end if;
  if not (select ready from public.gate_status()) then
    return jsonb_build_object('state', 'not_ready');
  end if;
  -- Only this school's own codes count. Anything else, including another school's real card,
  -- gets exactly the same answer as a made-up code.
  if v_code !~ '^[ABCDEFGHJKMNPQRSTUVWXYZ23456789]{24}$' then
    return jsonb_build_object('state', 'not_recognised');
  end if;
  select * into v_card from public.card_token where token = v_code and school_id = v_me.school_id;
  if v_card.id is null then
    select * into v_pass from public.day_pass where token = v_code and school_id = v_me.school_id;
    if v_pass.id is null then
      return jsonb_build_object('state', 'not_recognised');
    end if;
  end if;
  select * into v_student from public.student where id = coalesce(v_card.student_id, v_pass.student_id);

  if v_card.status = 'blocked' then
    return jsonb_build_object('state', 'card_disabled', 'student', platform.gate_student(v_student),
                              'blocked_at', v_card.blocked_at);
  end if;
  if v_pass.id is not null and v_pass.valid_on <> platform.school_today(v_me.school_id) then
    return jsonb_build_object('state', 'pass_expired', 'student', platform.gate_student(v_student),
                              'valid_on', v_pass.valid_on);
  end if;
  return platform.gate_decide(v_me, v_student.id, p_method, p_gate, v_card.id, v_pass.id, null, null, p_confirm_reentry)
    || jsonb_build_object('day_pass', v_pass.id is not null);
end $$;

-- A manual entry for a student found by search, with a reason (FR-5.7).
create function public.gate_manual(p_student_id uuid, p_reason text, p_note text, p_gate text,
                                   p_confirm_reentry boolean default false)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_me public.school_member := platform.require_gate();
begin
  if p_reason is null or p_reason not in ('forgot_card', 'damaged_card', 'other') then
    raise exception 'Choose why this is a manual entry.' using errcode = 'check_violation';
  end if;
  if p_reason = 'other' and length(btrim(coalesce(p_note, ''))) < 3 then
    raise exception 'Say briefly why this is a manual entry.' using errcode = 'check_violation';
  end if;
  if not (select ready from public.gate_status()) then
    return jsonb_build_object('state', 'not_ready');
  end if;
  return platform.gate_decide(v_me, p_student_id, 'manual', p_gate, null, null, p_reason, p_note, p_confirm_reentry);
end $$;

-- Search by name or admission number (FR-5.2): name, class, photo and today's state only.
create function public.gate_search(p_query text)
returns table (student_id uuid, full_name text, class_label text, photo_path text, today text)
language sql stable security definer set search_path = '' as $$
  with me as (select school_id from platform.require_gate())
  select s.id, s.full_name, public.class_label(c.level, c.arm), s.photo_path,
         coalesce((select e.kind from platform.gate_entries_today(me.school_id, s.id) e limit 1), 'none')
  from public.student s
  cross join me
  left join public.class c on c.id = s.class_id
  where s.school_id = me.school_id and s.status = 'active'
    and length(btrim(coalesce(p_query, ''))) >= 2
    and (s.full_name ilike '%' || btrim(p_query) || '%' or s.admission_no ilike btrim(p_query) || '%')
  order by s.full_name
  limit 8
$$;

-- The last 10 entries today at this school, so officers can spot mistakes (FR-5.10).
create function public.gate_recent()
returns table (event_id uuid, at timestamptz, kind text, method text, gate text, full_name text,
               class_label text, is_late boolean, corrected boolean)
language sql stable security definer set search_path = '' as $$
  with me as (select school_id from platform.require_gate())
  select e.id, e.at, e.kind, e.method, e.gate, s.full_name, public.class_label(c.level, c.arm), e.is_late,
         exists (select 1 from public.attendance_correction x where x.event_id = e.id)
  from public.attendance_event e
  cross join me
  join platform.schools sc on sc.id = me.school_id
  join public.student s on s.id = e.student_id
  left join public.class c on c.id = s.class_id
  where e.school_id = me.school_id
    and (e.at at time zone sc.timezone)::date = (now() at time zone sc.timezone)::date
  order by e.at desc
  limit 10
$$;

-- ---------- What admins call ----------

-- Today at the gate, one line per student at school (PRD flow 7.3).
create function public.gate_today()
returns table (student_id uuid, full_name text, class_label text, state text, first_in timestamptz,
               last_out timestamptz, is_late boolean, manual int)
language sql stable security definer set search_path = '' as $$
  with me as (select school_id from platform.require_admin())
  select s.id, s.full_name, public.class_label(c.level, c.arm),
         coalesce((select e.kind from platform.gate_entries_today(me.school_id, s.id) e limit 1), 'none'),
         (select min(e.at) from platform.gate_entries_today(me.school_id, s.id) e where e.kind = 'in'),
         (select max(e.at) from platform.gate_entries_today(me.school_id, s.id) e where e.kind = 'out'),
         coalesce((select bool_or(e.is_late) from platform.gate_entries_today(me.school_id, s.id) e), false),
         (select count(*)::int from platform.gate_entries_today(me.school_id, s.id) e where e.method = 'manual')
  from public.student s
  cross join me
  left join public.class c on c.id = s.class_id
  where s.school_id = me.school_id and s.status = 'active'
  order by s.full_name
$$;

-- Every entry today, newest first, with who recorded it and any correction.
create function public.gate_today_entries()
returns table (event_id uuid, at timestamptz, kind text, method text, gate text, student_id uuid, full_name text,
               class_label text, officer_name text, manual_reason text, manual_note text, is_late boolean,
               left_early boolean, reentry boolean, corrected_reason text, corrected_by text)
language sql stable security definer set search_path = '' as $$
  with me as (select school_id from platform.require_admin())
  select e.id, e.at, e.kind, e.method, e.gate, s.id, s.full_name, public.class_label(c.level, c.arm),
         e.officer_name, e.manual_reason, e.manual_note, e.is_late, e.left_early, e.reentry, x.reason, x.by_name
  from public.attendance_event e
  cross join me
  join platform.schools sc on sc.id = me.school_id
  join public.student s on s.id = e.student_id
  left join public.class c on c.id = s.class_id
  left join public.attendance_correction x on x.event_id = e.id
  where e.school_id = me.school_id
    and (e.at at time zone sc.timezone)::date = (now() at time zone sc.timezone)::date
  order by e.at desc
$$;

-- Cancel a wrong entry, with a reason (FR-5.13). Logged.
create function public.gate_correct(p_event_id uuid, p_reason text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_me public.school_member := platform.require_admin();
  v_name text;
begin
  if length(btrim(coalesce(p_reason, ''))) < 3 then
    raise exception 'Say briefly why this entry is wrong.' using errcode = 'check_violation';
  end if;
  select s.full_name into v_name from public.attendance_event e join public.student s on s.id = e.student_id
   where e.id = p_event_id and e.school_id = v_me.school_id;
  if v_name is null then
    raise exception 'Entry not found.' using errcode = 'no_data_found';
  end if;
  if exists (select 1 from public.attendance_correction where event_id = p_event_id) then
    raise exception 'This entry has already been fixed.' using errcode = 'unique_violation';
  end if;
  insert into public.attendance_correction (school_id, event_id, reason, by_id, by_name)
  values (v_me.school_id, p_event_id, btrim(p_reason), v_me.user_id, v_me.full_name);
  perform platform.record_log(v_me.school_id, 'gate_corrected', v_name,
    jsonb_build_object('event_id', p_event_id, 'reason', btrim(p_reason)));
end $$;

-- Clear a student to leave early today (FR-5.11). Logged.
create function public.early_dismissal_set(p_student_id uuid, p_reason text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_me public.school_member := platform.require_admin();
  v_name text;
  v_today date := platform.school_today(v_me.school_id);
begin
  if length(btrim(coalesce(p_reason, ''))) < 3 then
    raise exception 'Say briefly why the student may leave early.' using errcode = 'check_violation';
  end if;
  select full_name into v_name from public.student
   where id = p_student_id and school_id = v_me.school_id and status = 'active';
  if v_name is null then
    raise exception 'Student not found.' using errcode = 'no_data_found';
  end if;
  insert into public.early_dismissal (school_id, student_id, day, reason, by_id, by_name)
  values (v_me.school_id, p_student_id, v_today, btrim(p_reason), v_me.user_id, v_me.full_name)
  on conflict (student_id, day) do update set reason = excluded.reason, by_id = excluded.by_id,
    by_name = excluded.by_name, at = now();
  perform platform.record_log(v_me.school_id, 'early_dismissal', v_name,
    jsonb_build_object('student_id', p_student_id, 'reason', btrim(p_reason)));
end $$;

-- Is this student cleared to leave early today? (For their record page.)
create function public.early_dismissal_today(p_student_id uuid)
returns table (reason text, by_name text, at timestamptz)
language sql stable security definer set search_path = '' as $$
  select d.reason, d.by_name, d.at from public.early_dismissal d, platform.require_admin() me
  where d.student_id = p_student_id and d.school_id = me.school_id and d.day = platform.school_today(me.school_id)
$$;

-- A day pass for today (FR-4.5). Returns what goes on the printed pass; the code is only
-- ever printed inside the QR, never shown on a screen. Logged.
create function public.day_pass_issue(p_student_id uuid)
returns table (token text, valid_on date, full_name text, admission_no text, class_label text, photo_path text)
language plpgsql security definer set search_path = '' as $$
declare
  v_me public.school_member := platform.require_admin();
  v_student public.student;
  v_token text;
  v_today date := platform.school_today(v_me.school_id);
begin
  select * into v_student from public.student
   where id = p_student_id and school_id = v_me.school_id and status = 'active';
  if v_student.id is null then
    raise exception 'Student not found.' using errcode = 'no_data_found';
  end if;
  loop
    v_token := platform.new_card_token();
    -- Codes are unique across cards and passes, at every school.
    exit when not exists (select 1 from public.card_token c where c.token = v_token);
  end loop;
  insert into public.day_pass (school_id, student_id, token, valid_on, issued_by)
  values (v_me.school_id, v_student.id, v_token, v_today, v_me.user_id);
  perform platform.record_log(v_me.school_id, 'day_pass_issued', v_student.full_name,
    jsonb_build_object('student_id', v_student.id, 'valid_on', v_today));
  return query
    select v_token, v_today, v_student.full_name, v_student.admission_no,
           (select public.class_label(c.level, c.arm) from public.class c where c.id = v_student.class_id),
           v_student.photo_path;
end $$;

-- The school day's times (start, late, close) and the duplicate window. Logged.
create function public.school_times()
returns table (start_time time, late_after time, close_time time, duplicate_seconds int)
language sql stable security definer set search_path = '' as $$
  select s.start_time, s.late_after, s.close_time, s.duplicate_window_seconds
  from platform.schools s where s.id = (platform.require_admin()).school_id
$$;

create function public.school_times_set(p_start time, p_late time, p_close time, p_duplicate_seconds int)
returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_me public.school_member := platform.require_admin();
begin
  if p_start is null or p_late is null or p_close is null then
    raise exception 'Fill in all three times.' using errcode = 'check_violation';
  end if;
  if not (p_start <= p_late and p_late < p_close) then
    raise exception 'The late time must be at or after the start time, and before closing time.'
      using errcode = 'check_violation';
  end if;
  if p_duplicate_seconds is null or p_duplicate_seconds not between 5 and 300 then
    raise exception 'The repeat-scan wait must be between 5 and 300 seconds.' using errcode = 'check_violation';
  end if;
  update platform.schools set start_time = p_start, late_after = p_late, close_time = p_close,
    duplicate_window_seconds = p_duplicate_seconds, updated_at = now()
   where id = v_me.school_id;
  perform platform.record_log(v_me.school_id, 'school_times_changed', null,
    jsonb_build_object('start', p_start, 'late', p_late, 'close', p_close, 'duplicate_seconds', p_duplicate_seconds));
end $$;

-- Today's numbers for the admin home page.
create function public.gate_today_summary()
returns table (in_school int, left_school int, late int, not_arrived int, manual int)
language sql stable security definer set search_path = '' as $$
  select count(*) filter (where t.state = 'in')::int,
         count(*) filter (where t.state = 'out')::int,
         count(*) filter (where t.is_late)::int,
         count(*) filter (where t.state = 'none')::int,
         coalesce(sum(t.manual), 0)::int
  from public.gate_today() t
$$;

-- Demo and test school times (server secret key only). Demo data keeps times a school has set
-- (p_overwrite false); browser tests set exact ones.
create function public.platform_seed_school_times(
  p_subdomain text, p_start time, p_late time, p_close time, p_duplicate_seconds int default 30,
  p_overwrite boolean default false)
returns void
language sql security definer set search_path = '' as $$
  update platform.schools set start_time = p_start, late_after = p_late, close_time = p_close,
    duplicate_window_seconds = p_duplicate_seconds
  where subdomain = p_subdomain and (p_overwrite or start_time is null)
$$;

-- ---------- Who may call what ----------

revoke all on function platform.gate_records_guard() from public, anon, authenticated;
revoke all on function platform.require_gate() from public, anon, authenticated;
revoke all on function platform.school_today(uuid) from public, anon, authenticated;
revoke all on function platform.gate_entries_today(uuid, uuid) from public, anon, authenticated;
revoke all on function platform.queue_parent_messages(uuid) from public, anon, authenticated;
revoke all on function platform.gate_student(public.student) from public, anon, authenticated;
revoke all on function platform.gate_decide(public.school_member, uuid, text, text, uuid, uuid, text, text, boolean)
  from public, anon, authenticated;

revoke all on function public.gate_status() from public, anon;
revoke all on function public.gate_scan(text, text, text, boolean) from public, anon;
revoke all on function public.gate_manual(uuid, text, text, text, boolean) from public, anon;
revoke all on function public.gate_search(text) from public, anon;
revoke all on function public.gate_recent() from public, anon;
revoke all on function public.gate_today() from public, anon;
revoke all on function public.gate_today_entries() from public, anon;
revoke all on function public.gate_today_summary() from public, anon;
revoke all on function public.gate_correct(uuid, text) from public, anon;
revoke all on function public.early_dismissal_set(uuid, text) from public, anon;
revoke all on function public.early_dismissal_today(uuid) from public, anon;
revoke all on function public.day_pass_issue(uuid) from public, anon;
revoke all on function public.school_times() from public, anon;
revoke all on function public.school_times_set(time, time, time, int) from public, anon;
revoke all on function public.platform_seed_school_times(text, time, time, time, int, boolean) from public, anon, authenticated;

grant execute on function public.gate_status() to authenticated;
grant execute on function public.gate_scan(text, text, text, boolean) to authenticated;
grant execute on function public.gate_manual(uuid, text, text, text, boolean) to authenticated;
grant execute on function public.gate_search(text) to authenticated;
grant execute on function public.gate_recent() to authenticated;
grant execute on function public.gate_today() to authenticated;
grant execute on function public.gate_today_entries() to authenticated;
grant execute on function public.gate_today_summary() to authenticated;
grant execute on function public.gate_correct(uuid, text) to authenticated;
grant execute on function public.early_dismissal_set(uuid, text) to authenticated;
grant execute on function public.early_dismissal_today(uuid) to authenticated;
grant execute on function public.day_pass_issue(uuid) to authenticated;
grant execute on function public.school_times() to authenticated;
grant execute on function public.school_times_set(time, time, time, int) to authenticated;
grant execute on function public.platform_seed_school_times(text, time, time, time, int, boolean) to service_role;
