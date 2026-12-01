-- Step 11 (owner, 1 December 2026): a child's attendance this term, on the child's page, for their
-- parents (and the student, class teacher and office, who may open that page already).
--
-- The same rules as the office's attendance (20261108090000_attendance.sql): school days only,
-- a corrected entry doesn't count, late is decided by the day's first arrival, excused days show
-- as excused, and days before the child joined don't count. Days before the school's first gate
-- scan don't count either: a school that starts using Wardwise mid-term mustn't show every
-- earlier day as an absence.

create function public.child_attendance(p_student uuid)
returns table (term_number int, day date, status text, first_in timestamptz, last_out timestamptz,
               left_early boolean, excused_reason text)
language plpgsql stable security definer set search_path = '' as $$
declare
  v record;
  v_tz text;
  v_today date;
  v_term public.term;
  v_joined date;
  v_from date;
begin
  -- Only the child's family, the class teacher, the proprietor and admins (otherwise "Not found").
  select * into v from platform.child_access(p_student);
  select s.timezone into v_tz from platform.schools s where s.id = v.school_id;
  v_today := platform.school_today(v.school_id);

  -- This term, or the last one if the school is between terms.
  select t.* into v_term
  from public.term t
  join public.class c on c.id = v.class_id and c.academic_year_id = t.academic_year_id
  where t.starts_on <= v_today
  order by t.starts_on desc
  limit 1;
  if v_term.id is null then
    return;
  end if;
  select st.admission_date into v_joined from public.student st where st.id = p_student;
  select greatest(v_term.starts_on, coalesce(min((e.at at time zone v_tz)::date), v_today)) into v_from
  from public.attendance_event e where e.school_id = v.school_id;

  return query
    with days as (
      select d::date as day
      from generate_series(v_from, least(v_term.ends_on, v_today), interval '1 day') d
      where platform.is_school_day(v.school_id, d::date)
        and (v_joined is null or d::date >= v_joined)),
    marks as (
      select (e.at at time zone v_tz)::date as day,
             min(e.at) filter (where e.kind = 'in') as first_in,
             max(e.at) filter (where e.kind = 'out') as last_out,
             (array_agg(e.is_late order by e.at) filter (where e.kind = 'in'))[1] as late,
             coalesce(bool_or(e.left_early) filter (where e.kind = 'out'), false) as left_early
      from public.attendance_event e
      where e.student_id = p_student
        and e.at >= (v_from::timestamp at time zone v_tz)
        and e.at < ((least(v_term.ends_on, v_today) + 1)::timestamp at time zone v_tz)
        and not exists (select 1 from public.attendance_correction x where x.event_id = e.id)
      group by 1)
    select v_term.number::int, d.day,
           case when m.first_in is not null and m.late then 'late'
                when m.first_in is not null then 'present'
                when x.id is not null then 'excused'
                else 'absent' end,
           m.first_in, m.last_out, coalesce(m.left_early, false), x.reason
    from days d
    left join marks m on m.day = d.day
    left join public.excused_absence x on x.student_id = p_student and x.day = d.day
    order by d.day desc;
end $$;

revoke all on function public.child_attendance(uuid) from public, anon, authenticated, service_role;
grant execute on function public.child_attendance(uuid) to authenticated, service_role;
