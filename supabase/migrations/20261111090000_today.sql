-- Stage 9: the admin's Today dashboard (PRD 6.14), exports of key lists (FR-14.3), each child's
-- status today for parents (PRD flow 7.4), and each school's usage in the owner console
-- (DECISIONS, 23 October: "view usage waits until there's something to count").
-- No new tables: everything is read from the gate, message and student records.

-- ---------- Today, at a glance (FR-14.1) ----------

create function public.today_overview()
returns table (school_day boolean, in_school int, left_school int, late int, not_arrived int, manual int,
               failed_messages int, waiting_messages int, last_scan_at timestamptz, last_scan_gate text,
               absence_auto boolean, absence_at time, absence_sent_count int, absence_sent_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
declare
  v_me public.school_member := platform.require_admin();
  v_school platform.schools;
  v_today date;
  g record;
  v_last record;
  v_alert record;
begin
  select * into v_school from platform.schools where id = v_me.school_id;
  v_today := (now() at time zone v_school.timezone)::date;
  select * into g from public.gate_today_summary();
  select e.at, e.gate into v_last from public.attendance_event e
   where e.school_id = v_me.school_id
     and not exists (select 1 from public.attendance_correction x where x.event_id = e.id)
   order by e.at desc limit 1;
  select a.at, coalesce((a.details ->> 'count')::int, 0) as n into v_alert from public.audit_log a
   where a.school_id = v_me.school_id and a.action = 'absence_alerts_sent'
     and (a.at at time zone v_school.timezone)::date = v_today
   order by a.at desc limit 1;
  return query select
    platform.is_school_day(v_me.school_id, v_today),
    g.in_school, g.left_school, g.late, g.not_arrived, g.manual,
    -- A message "failed" for the office only if nothing reached the parent: no SMS fallback on its way.
    (select count(*)::int from public.message m
      where m.school_id = v_me.school_id and m.day = v_today and m.kind <> 'password_code' and m.status = 'failed'
        and not exists (select 1 from public.message f where f.fallback_of = m.id and f.status <> 'failed')),
    (select count(*)::int from public.message m
      where m.school_id = v_me.school_id and m.day = v_today and m.kind <> 'password_code' and m.status in ('queued', 'sending')),
    v_last.at, v_last.gate,
    v_school.absence_auto_send, v_school.absence_alert_time,
    v_alert.n, v_alert.at;
end $$;

-- ---------- Students list export (FR-14.3) ----------

-- The student list as filtered on the Students page, with the main parent and consent. Logged.
create function public.students_export(p_class_id uuid default null, p_status public.student_status default 'active')
returns table (admission_no text, full_name text, class_label text, status text, gender text, date_of_birth date,
               parent_name text, parent_phone text, relationship text, consent text, other_parents int)
language plpgsql security definer set search_path = '' as $$
declare
  v_me public.school_member := platform.require_admin();
  v_count int;
begin
  return query
    select s.admission_no, s.full_name, public.class_label(c.level, c.arm), s.status::text, s.gender, s.date_of_birth,
           g.full_name, g.phone, sg.relationship,
           case when g.id is null then null when g.consent_on is null then 'Not recorded' else g.consent_method || ', ' || g.consent_on end,
           (select count(*)::int from public.student_guardian o where o.student_id = s.id) - (case when g.id is null then 0 else 1 end)
    from public.student s
    left join public.class c on c.id = s.class_id
    left join lateral (
      select x.* from public.student_guardian x where x.student_id = s.id order by x.is_primary desc limit 1) sg on true
    left join public.guardian g on g.id = sg.guardian_id
    where s.school_id = v_me.school_id
      and (p_class_id is null or s.class_id = p_class_id)
      and (p_status is null or s.status = p_status)
    order by c.level nulls last, c.arm, s.full_name;
  get diagnostics v_count = row_count;
  perform platform.record_log(v_me.school_id, 'students_exported', null,
    jsonb_build_object('count', v_count, 'class_id', p_class_id, 'status', p_status));
end $$;

-- ---------- A parent's (or student's) children today (PRD flow 7.4) ----------

create function public.my_family_today()
returns table (student_id uuid, full_name text, class_label text, state text, first_in timestamptz, last_out timestamptz, late boolean)
language sql stable security definer set search_path = '' as $$
  with me as (select * from public.my_membership()),
  sc as (select s.* from platform.schools s, me where s.id = me.school_id)
  select st.id, st.full_name, public.class_label(c.level, c.arm),
         case
           when not platform.is_school_day(me.school_id, (now() at time zone sc.timezone)::date)
                and not exists (select 1 from platform.gate_entries_today(me.school_id, st.id)) then 'no_school'
           else coalesce((select e.kind from platform.gate_entries_today(me.school_id, st.id) e limit 1), 'none') end,
         (select min(e.at) from platform.gate_entries_today(me.school_id, st.id) e where e.kind = 'in'),
         (select max(e.at) from platform.gate_entries_today(me.school_id, st.id) e where e.kind = 'out'),
         coalesce((select bool_or(e.is_late) from platform.gate_entries_today(me.school_id, st.id) e), false)
  from me, sc, public.student st
  left join public.class c on c.id = st.class_id
  where me.role in ('parent', 'student') and st.school_id = me.school_id
    and st.id = any (public.my_family_student_ids())
  order by st.full_name
$$;

-- ---------- Each school's usage, for the platform owner ----------

-- Counts only, never names. Every look is written to the console log.
create function public.console_school_usage(p_school_id uuid)
returns table (students int, working_cards int, scans_this_month int, messages_this_month int, staff int)
language plpgsql security definer set search_path = '' as $$
declare
  v_tz text;
begin
  perform platform.require_owner();
  select s.timezone into v_tz from platform.schools s where s.id = p_school_id;
  if v_tz is null then
    raise exception 'School not found.' using errcode = 'no_data_found';
  end if;
  perform platform.log('viewed_usage', p_school_id, '{}');
  return query select
    (select count(*)::int from public.student st where st.school_id = p_school_id and st.status = 'active'),
    (select count(*)::int from public.card_token c where c.school_id = p_school_id and c.status = 'active'),
    (select count(*)::int from public.attendance_event e where e.school_id = p_school_id
       and date_trunc('month', e.at at time zone v_tz) = date_trunc('month', now() at time zone v_tz)),
    (select count(*)::int from public.message m where m.school_id = p_school_id and m.status <> 'not_sent'
       and date_trunc('month', m.created_at at time zone v_tz) = date_trunc('month', now() at time zone v_tz)),
    (select count(*)::int from public.school_member mb where mb.school_id = p_school_id and mb.status = 'active'
       and mb.role in ('proprietor', 'school_admin', 'teacher', 'gate_officer'));
end $$;

revoke all on function public.today_overview() from public, anon;
revoke all on function public.students_export(uuid, public.student_status) from public, anon;
revoke all on function public.my_family_today() from public, anon;
revoke all on function public.console_school_usage(uuid) from public, anon;
grant execute on function public.today_overview() to authenticated;
grant execute on function public.students_export(uuid, public.student_status) to authenticated;
grant execute on function public.my_family_today() to authenticated;
grant execute on function public.console_school_usage(uuid) to authenticated;
