-- Stage 8: attendance and reports (PRD 6.7), the holiday calendar (FR-15.2) and automatic
-- absence alerts (FR-6.3, held back from Stage 7).
--
-- Attendance is never typed in. Each school day's mark for each student is worked out from the
-- gate records (Stage 6), so a report always matches the scans (PRD section 18):
--   present  checked in, on time        late     first arrival after the late time
--   absent   no arrival                  excused  absent, with a reason the office recorded
-- plus "left early" when they left before closing time. Cancelled entries don't count.
-- A school day is a weekday inside one of the school's terms that isn't a holiday.

-- ---------- Holidays and other non-school days ----------

create table public.non_school_day (
  id          uuid primary key default gen_random_uuid(),
  school_id   uuid not null references platform.schools (id),
  day         date not null,
  name        text not null,
  created_at  timestamptz not null default now(),
  constraint non_school_day_once unique (school_id, day),
  constraint non_school_day_name check (length(btrim(name)) between 2 and 80)
);

-- ---------- Excused absences (FR-7.5) ----------

create table public.excused_absence (
  id          uuid primary key default gen_random_uuid(),
  school_id   uuid not null,
  student_id  uuid not null,
  day         date not null,
  reason      text not null,
  by_id       uuid references auth.users (id),
  by_name     text,
  at          timestamptz not null default now(),
  foreign key (school_id, student_id) references public.student (school_id, id),
  constraint excused_absence_once unique (student_id, day),
  constraint excused_absence_reason check (length(btrim(reason)) between 3 and 200)
);

alter table public.non_school_day  enable row level security;
alter table public.excused_absence enable row level security;

-- The calendar holds no personal data: everyone at the school may read it.
create policy non_school_day_read on public.non_school_day for select to authenticated
  using (school_id = public.my_school_id());
-- Excuses are about a child: admins, the class teacher, and the child's family.
create policy excused_absence_read on public.excused_absence for select to authenticated
  using (school_id = public.my_school_id() and (
    public.is_school_admin()
    or student_id = any (public.my_family_student_ids())
    or exists (select 1 from public.student s where s.id = student_id and s.class_id = any (public.my_class_ids()))));

revoke all on public.non_school_day, public.excused_absence from anon;
revoke insert, update, delete, truncate on public.non_school_day, public.excused_absence from authenticated;

-- ---------- School days ----------

-- A weekday inside one of the school's terms, not a holiday. A school with no terms yet counts
-- every weekday, so the gate and reports work before the year is set up.
create function platform.is_school_day(p_school_id uuid, p_day date) returns boolean
language sql stable security definer set search_path = '' as $$
  select extract(isodow from p_day) < 6
    and not exists (select 1 from public.non_school_day n where n.school_id = p_school_id and n.day = p_day)
    and (exists (select 1 from public.term t where t.school_id = p_school_id and p_day between t.starts_on and t.ends_on)
         or not exists (select 1 from public.term t where t.school_id = p_school_id))
$$;

-- Who may see attendance: the proprietor and admins (whole school) or a teacher (own classes).
-- Returns the person, and the classes they're limited to (null = all).
create function platform.require_attendance_viewer(p_class_id uuid)
returns table (school_id uuid, user_id uuid, full_name text, classes uuid[])
language plpgsql stable security definer set search_path = '' as $$
declare
  v_me public.school_member := public.my_membership();
begin
  if v_me.user_id is not null and v_me.role in ('proprietor', 'school_admin') then
    return query select v_me.school_id, v_me.user_id, v_me.full_name, null::uuid[];
  elsif v_me.user_id is not null and v_me.role = 'teacher'
        and (p_class_id is null or p_class_id = any (public.my_class_ids())) then
    return query select v_me.school_id, v_me.user_id, v_me.full_name, public.my_class_ids();
  else
    raise exception 'Only the proprietor, school admins and class teachers can see attendance.'
      using errcode = 'insufficient_privilege';
  end if;
end $$;

-- ---------- Daily attendance (FR-7.1) ----------

-- One row per student per school day in the range (at most about a year). Filter by class or
-- student; teachers see only their own classes.
create function public.attendance_days(p_from date, p_to date, p_class_id uuid default null, p_student_id uuid default null)
returns table (student_id uuid, full_name text, admission_no text, class_label text, day date, status text,
               first_in timestamptz, last_out timestamptz, left_early boolean, manual boolean, excused_reason text)
language plpgsql stable security definer set search_path = '' as $$
declare
  v record;
  v_tz text;
begin
  select * into v from platform.require_attendance_viewer(p_class_id);
  if p_from is null or p_to is null or p_to < p_from or p_to - p_from > 400 then
    raise exception 'Choose dates no more than about a year apart.' using errcode = 'check_violation';
  end if;
  select s.timezone into v_tz from platform.schools s where s.id = v.school_id;
  return query
    with days as (
      select d::date as day from generate_series(p_from, p_to, interval '1 day') d
      where platform.is_school_day(v.school_id, d::date)),
    pupils as (
      select st.id, st.full_name, st.admission_no, public.class_label(c.level, c.arm) as class_label, st.admission_date
      from public.student st
      left join public.class c on c.id = st.class_id
      where st.school_id = v.school_id and st.status = 'active'
        and (p_class_id is null or st.class_id = p_class_id)
        and (p_student_id is null or st.id = p_student_id)
        and (v.classes is null or st.class_id = any (v.classes))),
    marks as (
      select e.student_id, (e.at at time zone v_tz)::date as day,
             min(e.at) filter (where e.kind = 'in') as first_in,
             max(e.at) filter (where e.kind = 'out') as last_out,
             -- Late is decided by the day's first arrival only.
             (array_agg(e.is_late order by e.at) filter (where e.kind = 'in'))[1] as late,
             coalesce(bool_or(e.left_early) filter (where e.kind = 'out'), false) as left_early,
             bool_or(e.method = 'manual') as manual
      from public.attendance_event e
      where e.school_id = v.school_id
        and e.at >= (p_from::timestamp at time zone v_tz) and e.at < ((p_to + 1)::timestamp at time zone v_tz)
        and not exists (select 1 from public.attendance_correction x where x.event_id = e.id)
      group by e.student_id, (e.at at time zone v_tz)::date)
    select p.id, p.full_name, p.admission_no, p.class_label, d.day,
           case when m.first_in is not null and m.late then 'late'
                when m.first_in is not null then 'present'
                when x.id is not null then 'excused'
                else 'absent' end,
           m.first_in, m.last_out, coalesce(m.left_early, false), coalesce(m.manual, false), x.reason
    from pupils p
    cross join days d
    left join marks m on m.student_id = p.id and m.day = d.day
    left join public.excused_absence x on x.student_id = p.id and x.day = d.day
    -- Days before a student joined don't count against them.
    where p.admission_date is null or d.day >= p.admission_date
    order by p.class_label nulls last, p.full_name, d.day;
end $$;

-- Totals per student for a range (FR-7.3, FR-7.7: term and year summaries).
create function public.attendance_summary(p_from date, p_to date, p_class_id uuid default null, p_student_id uuid default null)
returns table (student_id uuid, full_name text, admission_no text, class_label text, school_days int, present int,
               late int, absent int, excused int, left_early int, manual int, rate numeric)
language sql stable security definer set search_path = '' as $$
  select d.student_id, d.full_name, d.admission_no, d.class_label,
         count(*)::int,
         count(*) filter (where d.status in ('present', 'late'))::int,
         count(*) filter (where d.status = 'late')::int,
         count(*) filter (where d.status = 'absent')::int,
         count(*) filter (where d.status = 'excused')::int,
         count(*) filter (where d.left_early)::int,
         count(*) filter (where d.manual)::int,
         round(100.0 * count(*) filter (where d.status in ('present', 'late')) / nullif(count(*), 0), 1)
  from public.attendance_days(p_from, p_to, p_class_id, p_student_id) d
  group by d.student_id, d.full_name, d.admission_no, d.class_label
  order by d.class_label nulls last, d.full_name
$$;

-- Repeat late-comers and absentees (FR-7.4): p_min or more times in the last p_weeks weeks.
create function public.attendance_repeat(p_weeks int default 4, p_min int default 3, p_class_id uuid default null)
returns table (student_id uuid, full_name text, class_label text, late int, absent int)
language sql stable security definer set search_path = '' as $$
  with me as (select * from platform.require_attendance_viewer(p_class_id)),
  today as (select platform.school_today(me.school_id) as d from me)
  select s.student_id, s.full_name, s.class_label, s.late, s.absent
  from today, public.attendance_summary(today.d - greatest(1, least(p_weeks, 26)) * 7 + 1, today.d, p_class_id, null) s
  where s.late >= p_min or s.absent >= p_min
  order by greatest(s.late, s.absent) desc, s.full_name
$$;

-- Each week's share of school days attended and of late arrivals (FR-7.4 trends).
create function public.attendance_weekly(p_from date, p_to date, p_class_id uuid default null)
returns table (week_start date, attended numeric, late numeric)
language sql stable security definer set search_path = '' as $$
  select date_trunc('week', d.day)::date,
         round(100.0 * count(*) filter (where d.status in ('present', 'late')) / count(*), 1),
         round(100.0 * count(*) filter (where d.status = 'late') / count(*), 1)
  from public.attendance_days(p_from, p_to, p_class_id, null) d
  group by 1
  order by 1
$$;

-- A report download, for the audit log (CLAUDE.md rule 4: every look at sensitive records).
create function public.attendance_report_logged(p_what text, p_from date, p_to date, p_format text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v record;
begin
  select * into v from platform.require_attendance_viewer(null);
  perform platform.record_log(v.school_id, 'attendance_report', left(p_what, 120),
    jsonb_build_object('from', p_from, 'to', p_to, 'format', p_format));
end $$;

-- ---------- What admins change ----------

create function public.non_school_day_set(p_day date, p_name text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_me public.school_member := platform.require_admin();
begin
  if p_day is null or length(btrim(coalesce(p_name, ''))) < 2 then
    raise exception 'Give the day and a name, for example "Independence Day".' using errcode = 'check_violation';
  end if;
  insert into public.non_school_day (school_id, day, name) values (v_me.school_id, p_day, btrim(p_name))
  on conflict (school_id, day) do update set name = excluded.name;
  perform platform.record_log(v_me.school_id, 'non_school_day_set', btrim(p_name), jsonb_build_object('day', p_day));
end $$;

create function public.non_school_day_remove(p_day date) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_me public.school_member := platform.require_admin();
  v_name text;
begin
  delete from public.non_school_day where school_id = v_me.school_id and day = p_day returning name into v_name;
  if v_name is not null then
    perform platform.record_log(v_me.school_id, 'non_school_day_removed', v_name, jsonb_build_object('day', p_day));
  end if;
end $$;

-- Excuses for one or more days (at most 31), with a reason. School days only.
create function public.excused_absence_set(p_student_id uuid, p_from date, p_to date, p_reason text) returns int
language plpgsql security definer set search_path = '' as $$
declare
  v_me public.school_member := platform.require_admin();
  v_name text;
  v_count int := 0;
  d date;
begin
  if length(btrim(coalesce(p_reason, ''))) < 3 then
    raise exception 'Say briefly why, for example "Sick, mother called".' using errcode = 'check_violation';
  end if;
  if p_from is null or p_to is null or p_to < p_from or p_to - p_from > 30 then
    raise exception 'Choose one day, or up to a month of days.' using errcode = 'check_violation';
  end if;
  select full_name into v_name from public.student where id = p_student_id and school_id = v_me.school_id and status = 'active';
  if v_name is null then
    raise exception 'Student not found.' using errcode = 'no_data_found';
  end if;
  for d in select g::date from generate_series(p_from, p_to, interval '1 day') g loop
    if platform.is_school_day(v_me.school_id, d) then
      insert into public.excused_absence (school_id, student_id, day, reason, by_id, by_name)
      values (v_me.school_id, p_student_id, d, btrim(p_reason), v_me.user_id, v_me.full_name)
      on conflict (student_id, day) do update set reason = excluded.reason, by_id = excluded.by_id,
        by_name = excluded.by_name, at = now();
      v_count := v_count + 1;
    end if;
  end loop;
  perform platform.record_log(v_me.school_id, 'absence_excused', v_name,
    jsonb_build_object('student_id', p_student_id, 'from', p_from, 'to', p_to, 'reason', btrim(p_reason), 'count', v_count));
  return v_count;
end $$;

create function public.excused_absence_remove(p_student_id uuid, p_day date) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_me public.school_member := platform.require_admin();
  v_name text;
begin
  select full_name into v_name from public.student where id = p_student_id and school_id = v_me.school_id;
  delete from public.excused_absence where school_id = v_me.school_id and student_id = p_student_id and day = p_day;
  if found then
    perform platform.record_log(v_me.school_id, 'absence_excuse_removed', v_name, jsonb_build_object('day', p_day));
  end if;
end $$;

-- ---------- Absence alerts: never on days that aren't school days ----------

-- The alerts for one school today, shared by the office's button and the automatic run.
create function platform.absence_alerts_queue(p_school_id uuid) returns int
language plpgsql security definer set search_path = '' as $$
declare
  v_school platform.schools;
  v_today date;
  v_students int := 0;
  s record;
begin
  select * into v_school from platform.schools where id = p_school_id;
  v_today := (now() at time zone v_school.timezone)::date;
  if not platform.is_school_day(p_school_id, v_today) then return 0; end if;
  for s in
    select st.id from public.student st
    where st.school_id = p_school_id and st.status = 'active'
      and not exists (select 1 from platform.gate_entries_today(p_school_id, st.id))
      and not exists (select 1 from public.message m where m.student_id = st.id and m.kind = 'absence' and m.day = v_today)
      and not exists (select 1 from public.excused_absence x where x.student_id = st.id and x.day = v_today)
      and exists (select 1 from public.student_guardian sg where sg.student_id = st.id)
  loop
    perform platform.queue_for_student(p_school_id, s.id, 'absence', null, now());
    v_students := v_students + 1;
  end loop;
  return v_students;
end $$;

create or replace function public.absence_alerts_send() returns int
language plpgsql security definer set search_path = '' as $$
declare
  v_me public.school_member := platform.require_admin();
  v_students int;
begin
  v_students := platform.absence_alerts_queue(v_me.school_id);
  perform platform.record_log(v_me.school_id, 'absence_alerts_sent', null, jsonb_build_object('count', v_students));
  return v_students;
end $$;

create or replace function public.absence_alerts_due() returns int
language sql stable security definer set search_path = '' as $$
  with me as (select school_id from platform.require_admin()),
  sc as (select s.* from platform.schools s, me where s.id = me.school_id)
  select case when not platform.is_school_day(me.school_id, (now() at time zone sc.timezone)::date) then 0 else (
    select count(*)::int from public.student st
    where st.school_id = me.school_id and st.status = 'active'
      and not exists (select 1 from platform.gate_entries_today(me.school_id, st.id))
      and not exists (select 1 from public.message m where m.student_id = st.id and m.kind = 'absence'
                        and m.day = (now() at time zone sc.timezone)::date)
      and not exists (select 1 from public.excused_absence x where x.student_id = st.id
                        and x.day = (now() at time zone sc.timezone)::date)
      and exists (select 1 from public.student_guardian sg where sg.student_id = st.id)) end
  from me, sc
$$;

-- ---------- Automatic absence alerts (FR-6.3) ----------

alter table platform.schools add column absence_auto_last date;   -- the last school day it ran

-- Every few minutes: for each school with automatic alerts on, once its own clock passes the
-- alert time on a school day, queue the alerts, once that day. Logged as Wardwise.
create function platform.absence_alerts_auto() returns int
language plpgsql security definer set search_path = '' as $$
declare
  s platform.schools;
  v_local timestamp;
  v_count int;
  v_schools int := 0;
begin
  for s in select * from platform.schools where status = 'active' and absence_auto_send loop
    v_local := now() at time zone s.timezone;
    if v_local::time >= s.absence_alert_time and s.absence_auto_last is distinct from v_local::date
       and platform.is_school_day(s.id, v_local::date) then
      update platform.schools set absence_auto_last = v_local::date where id = s.id;
      v_count := platform.absence_alerts_queue(s.id);
      insert into public.audit_log (school_id, actor_id, actor_name, action, target_name, details)
      values (s.id, null, 'Wardwise (automatic)', 'absence_alerts_sent', null, jsonb_build_object('count', v_count, 'automatic', true));
      v_schools := v_schools + 1;
    end if;
  end loop;
  return v_schools;
end $$;

create function public.absence_auto_settings() returns table (auto boolean, at time)
language sql stable security definer set search_path = '' as $$
  select s.absence_auto_send, s.absence_alert_time from platform.schools s where s.id = (platform.require_admin()).school_id
$$;

create function public.absence_auto_set(p_on boolean, p_at time) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_me public.school_member := platform.require_admin();
begin
  if p_at is null then
    raise exception 'Choose the time to send absence alerts.' using errcode = 'check_violation';
  end if;
  update platform.schools set absence_auto_send = coalesce(p_on, false), absence_alert_time = p_at, updated_at = now()
   where id = v_me.school_id;
  perform platform.record_log(v_me.school_id, 'absence_auto_changed', null, jsonb_build_object('on', p_on, 'at', p_at));
end $$;

-- Demo and tests (server secret key only).
create function public.platform_seed_absence_auto(p_subdomain text, p_on boolean, p_at time) returns void
language sql security definer set search_path = '' as $$
  update platform.schools set absence_auto_send = p_on, absence_alert_time = p_at where subdomain = p_subdomain
$$;

-- The every-5-minutes job.
create extension if not exists pg_cron;
select cron.schedule('wardwise-absence-alerts', '*/5 * * * *', 'select platform.absence_alerts_auto()');

-- ---------- Who may call what ----------

revoke all on function platform.is_school_day(uuid, date) from public, anon, authenticated;
revoke all on function platform.require_attendance_viewer(uuid) from public, anon, authenticated;
revoke all on function platform.absence_alerts_queue(uuid) from public, anon, authenticated;
revoke all on function platform.absence_alerts_auto() from public, anon, authenticated;

revoke all on function public.attendance_days(date, date, uuid, uuid) from public, anon;
revoke all on function public.attendance_summary(date, date, uuid, uuid) from public, anon;
revoke all on function public.attendance_repeat(int, int, uuid) from public, anon;
revoke all on function public.attendance_weekly(date, date, uuid) from public, anon;
revoke all on function public.attendance_report_logged(text, date, date, text) from public, anon;
revoke all on function public.non_school_day_set(date, text) from public, anon;
revoke all on function public.non_school_day_remove(date) from public, anon;
revoke all on function public.excused_absence_set(uuid, date, date, text) from public, anon;
revoke all on function public.excused_absence_remove(uuid, date) from public, anon;
revoke all on function public.absence_auto_settings() from public, anon;
revoke all on function public.absence_auto_set(boolean, time) from public, anon;
revoke all on function public.platform_seed_absence_auto(text, boolean, time) from public, anon, authenticated;

grant execute on function public.attendance_days(date, date, uuid, uuid) to authenticated;
grant execute on function public.attendance_summary(date, date, uuid, uuid) to authenticated;
grant execute on function public.attendance_repeat(int, int, uuid) to authenticated;
grant execute on function public.attendance_weekly(date, date, uuid) to authenticated;
grant execute on function public.attendance_report_logged(text, date, date, text) to authenticated;
grant execute on function public.non_school_day_set(date, text) to authenticated;
grant execute on function public.non_school_day_remove(date) to authenticated;
grant execute on function public.excused_absence_set(uuid, date, date, text) to authenticated;
grant execute on function public.excused_absence_remove(uuid, date) to authenticated;
grant execute on function public.absence_auto_settings() to authenticated;
grant execute on function public.absence_auto_set(boolean, time) to authenticated;
grant execute on function public.platform_seed_absence_auto(text, boolean, time) to service_role;
