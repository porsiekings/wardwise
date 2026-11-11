-- Stage 9 follow-up (owner, 11 November 2026):
--   * The proprietor may change the school's name and short name from Settings. The colour and
--     the web address stay set by Wardwise.
--   * Teachers get a small live view of their own class on their home page.

-- ---------- The school's name, by the proprietor ----------

create function public.school_name_set(p_name text, p_short_name text) returns text
language plpgsql security definer set search_path = '' as $$
declare
  v_me public.school_member := public.my_membership();
  v_before platform.schools;
begin
  if v_me.user_id is null or v_me.role <> 'proprietor' then
    raise exception 'Only the proprietor can change the school''s name.' using errcode = 'insufficient_privilege';
  end if;
  if length(btrim(coalesce(p_name, ''))) not between 2 and 120 then
    raise exception 'The school''s name must be 2 to 120 characters.' using errcode = 'check_violation';
  end if;
  if length(btrim(coalesce(p_short_name, ''))) not between 2 and 40 then
    raise exception 'The short name must be 2 to 40 characters.' using errcode = 'check_violation';
  end if;
  select * into v_before from platform.schools where id = v_me.school_id;
  update platform.schools set name = btrim(p_name), short_name = btrim(p_short_name), updated_at = now()
   where id = v_me.school_id;
  perform platform.record_log(v_me.school_id, 'school_name_changed', btrim(p_name),
    jsonb_build_object('from', v_before.name, 'to', btrim(p_name),
                       'short_from', v_before.short_name, 'short_to', btrim(p_short_name)));
  -- The web address, so the app can refresh the school's pages straight away.
  return v_before.subdomain;
end $$;

-- ---------- A teacher's own class today ----------

-- One line per student in the classes the signed-in teacher leads: where they are today.
create function public.my_class_today()
returns table (student_id uuid, full_name text, class_id uuid, class_label text, state text,
               first_in timestamptz, last_out timestamptz, late boolean, school_day boolean)
language sql stable security definer set search_path = '' as $$
  with me as (select * from public.my_membership()),
  sc as (select s.* from platform.schools s, me where s.id = me.school_id)
  select st.id, st.full_name, st.class_id, public.class_label(c.level, c.arm),
         coalesce((select e.kind from platform.gate_entries_today(me.school_id, st.id) e limit 1), 'none'),
         (select min(e.at) from platform.gate_entries_today(me.school_id, st.id) e where e.kind = 'in'),
         (select max(e.at) from platform.gate_entries_today(me.school_id, st.id) e where e.kind = 'out'),
         coalesce((select bool_or(e.is_late) from platform.gate_entries_today(me.school_id, st.id) e), false),
         platform.is_school_day(me.school_id, (now() at time zone sc.timezone)::date)
  from me, sc, public.student st
  join public.class c on c.id = st.class_id
  where me.role = 'teacher' and st.school_id = me.school_id and st.status = 'active'
    and st.class_id = any (public.my_class_ids())
  order by c.level, c.arm, st.full_name
$$;

revoke all on function public.school_name_set(text, text) from public, anon;
revoke all on function public.my_class_today() from public, anon;
grant execute on function public.school_name_set(text, text) to authenticated;
grant execute on function public.my_class_today() to authenticated;
