-- Design stage (28 October 2026): the numbers on the proprietor's and admins' home page.
-- Read-only counts for the signed-in person's own school; nothing about any one student.

create function public.dashboard_summary()
returns table (students int, classes int, cards_to_print int, without_consent int, without_parent int, has_year boolean)
language sql stable security definer set search_path = '' as $$
  with me as (select school_id from platform.require_admin()),
  pupils as (
    select s.id from public.student s, me where s.school_id = me.school_id and s.status = 'active'
  )
  select
    (select count(*)::int from pupils),
    (select count(*)::int from public.class c join public.academic_year y on y.id = c.academic_year_id and y.is_current, me
      where c.school_id = me.school_id),
    -- Students at school whose working card isn't printed yet, or who have no card at all.
    (select count(*)::int from pupils p
      where not exists (select 1 from public.card_token t where t.student_id = p.id and t.status = 'active' and t.printed_at is not null)),
    -- Parents of students at school with no consent recorded (NDPA): they can't be messaged.
    (select count(distinct g.id)::int from public.guardian g
      join public.student_guardian sg on sg.guardian_id = g.id
      join pupils p on p.id = sg.student_id
      where g.consent_on is null),
    (select count(*)::int from pupils p where not exists (select 1 from public.student_guardian sg where sg.student_id = p.id)),
    (select exists (select 1 from public.academic_year y, me where y.school_id = me.school_id and y.is_current))
$$;

revoke all on function public.dashboard_summary() from public, anon;
grant execute on function public.dashboard_summary() to authenticated;
