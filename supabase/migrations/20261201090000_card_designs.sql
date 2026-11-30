-- Step 10 (Stage 10c-10, owner 27 and 30 November 2026): ID card designs.
--
-- Each school chooses one of four card designs: classic (the default, so nothing changes until a
-- school chooses), portrait, crest or stripes. Only the proprietor or an admin changes it, and the
-- change is logged. Anyone at the school may read which design is chosen (it isn't private).

alter table platform.schools add column card_design text not null default 'classic';
alter table platform.schools add constraint schools_card_design
  check (card_design in ('classic', 'portrait', 'crest', 'stripes'));

-- The design chosen by my school.
create function public.card_design() returns text
language sql stable security definer set search_path = '' as $$
  select s.card_design from platform.schools s where s.id = public.my_school_id()
$$;

create function public.card_design_set(p_design text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_me public.school_member := platform.require_people_manager();
  v_old text;
begin
  if p_design is null or p_design not in ('classic', 'portrait', 'crest', 'stripes') then
    raise exception 'Choose one of the four card designs.' using errcode = 'check_violation';
  end if;
  select card_design into v_old from platform.schools where id = v_me.school_id for update;
  if v_old = p_design then
    return;
  end if;
  update platform.schools set card_design = p_design where id = v_me.school_id;
  perform platform.school_log(v_me.school_id, 'card_design_changed', null,
    jsonb_build_object('design', p_design, 'was', v_old));
end $$;

revoke all on function public.card_design() from public, anon, authenticated, service_role;
revoke all on function public.card_design_set(text) from public, anon, authenticated, service_role;
grant execute on function public.card_design() to authenticated, service_role;
grant execute on function public.card_design_set(text) to authenticated, service_role;
