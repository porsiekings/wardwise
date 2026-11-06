-- Owner, 5 November 2026: some schools close earlier on Fridays (Samdeb: 4:00 pm on weekdays,
-- 1:00 pm on Friday). A school may set a Friday closing time; empty means the usual time.

alter table platform.schools add column close_time_friday time;

-- The closing time that applies on a given day where the school is.
create function platform.closing_time(p_school platform.schools, p_local timestamp) returns time
language sql immutable set search_path = '' as $$
  select case when extract(isodow from p_local) = 5 and p_school.close_time_friday is not null
              then p_school.close_time_friday else p_school.close_time end
$$;

-- The gate's decision, now using the day's own closing time (only that line changes).
create or replace function platform.gate_decide(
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
  if v_kind = 'out' and v_local::time < platform.closing_time(v_school, v_local) then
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

-- School times, with the Friday closing time.
drop function public.school_times();
create function public.school_times()
returns table (start_time time, late_after time, close_time time, close_time_friday time, duplicate_seconds int)
language sql stable security definer set search_path = '' as $$
  select s.start_time, s.late_after, s.close_time, s.close_time_friday, s.duplicate_window_seconds
  from platform.schools s where s.id = (platform.require_admin()).school_id
$$;

drop function public.school_times_set(time, time, time, int);
create function public.school_times_set(p_start time, p_late time, p_close time, p_duplicate_seconds int,
                                        p_close_friday time default null)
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
  if p_close_friday is not null and p_close_friday <= p_late then
    raise exception 'Friday''s closing time must be after the late time.' using errcode = 'check_violation';
  end if;
  if p_duplicate_seconds is null or p_duplicate_seconds not between 5 and 300 then
    raise exception 'The repeat-scan wait must be between 5 and 300 seconds.' using errcode = 'check_violation';
  end if;
  update platform.schools set start_time = p_start, late_after = p_late, close_time = p_close,
    close_time_friday = p_close_friday, duplicate_window_seconds = p_duplicate_seconds, updated_at = now()
   where id = v_me.school_id;
  perform platform.record_log(v_me.school_id, 'school_times_changed', null,
    jsonb_build_object('start', p_start, 'late', p_late, 'close', p_close, 'close_friday', p_close_friday,
                       'duplicate_seconds', p_duplicate_seconds));
end $$;

drop function public.platform_seed_school_times(text, time, time, time, int, boolean);
create function public.platform_seed_school_times(
  p_subdomain text, p_start time, p_late time, p_close time, p_duplicate_seconds int default 30,
  p_overwrite boolean default false, p_close_friday time default null)
returns void
language sql security definer set search_path = '' as $$
  update platform.schools set start_time = p_start, late_after = p_late, close_time = p_close,
    close_time_friday = p_close_friday, duplicate_window_seconds = p_duplicate_seconds
  where subdomain = p_subdomain and (p_overwrite or start_time is null)
$$;

revoke all on function platform.closing_time(platform.schools, timestamp) from public, anon, authenticated;
revoke all on function public.school_times() from public, anon;
revoke all on function public.school_times_set(time, time, time, int, time) from public, anon;
revoke all on function public.platform_seed_school_times(text, time, time, time, int, boolean, time) from public, anon, authenticated;
grant execute on function public.school_times() to authenticated;
grant execute on function public.school_times_set(time, time, time, int, time) to authenticated;
grant execute on function public.platform_seed_school_times(text, time, time, time, int, boolean, time) to service_role;
