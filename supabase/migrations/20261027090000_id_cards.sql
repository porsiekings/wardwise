-- Stage 5: student ID cards with QR codes (PRD 6.4, CLAUDE.md rule 3).
--
-- The QR on a card holds ONLY a random token: 24 characters from a 31-letter alphabet
-- without look-alikes, drawn from PostgreSQL's cryptographic generator with even odds per
-- letter (about 119 bits). It never contains a student ID or a school name (FR-4.2), and it
-- is unique across ALL schools, so another school's card can later be refused as simply
-- "Card not recognised" (DECISIONS v1.2 item 6).
-- Only the school's proprietor and admins can see cards; the token itself is never shown on
-- a screen, only printed inside the QR. Reissuing blocks the old card in the same step that
-- makes the new one (FR-4.4). Nothing is deleted.

create table public.card_token (
  id              uuid primary key default gen_random_uuid(),
  school_id       uuid not null,
  student_id      uuid not null,
  token           text not null,
  status          text not null default 'active',
  issued_at       timestamptz not null default now(),
  issued_by       uuid references auth.users (id),
  printed_at      timestamptz,
  blocked_at      timestamptz,
  blocked_reason  text,
  foreign key (school_id, student_id) references public.student (school_id, id),
  constraint card_token_unique   unique (token),
  constraint card_token_format   check (token ~ '^[ABCDEFGHJKMNPQRSTUVWXYZ23456789]{24}$'),
  constraint card_token_status   check (status in ('active', 'blocked')),
  constraint card_token_blocked  check ((status = 'blocked') = (blocked_at is not null)),
  constraint card_token_reason   check (blocked_reason in ('lost', 'damaged', 'stolen', 'other'))
);
-- One working card per student (FR-4.4).
create unique index card_token_one_active on public.card_token (student_id) where status = 'active';
create index card_token_by_school on public.card_token (school_id, status);

-- Cards can't be changed except by the functions below, and never deleted.
create function platform.card_token_guard() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_op = 'DELETE' then
    raise exception 'Cards are never deleted; block them instead.' using errcode = 'insufficient_privilege';
  end if;
  if new.token <> old.token or new.student_id <> old.student_id or new.school_id <> old.school_id
     or (old.status = 'blocked' and new.status <> 'blocked') then
    raise exception 'A card''s code never changes, and a blocked card stays blocked.' using errcode = 'insufficient_privilege';
  end if;
  return new;
end $$;
create trigger card_token_guarded before update or delete on public.card_token
  for each row execute function platform.card_token_guard();

alter table public.card_token enable row level security;
create policy card_token_admin_read on public.card_token for select to authenticated
  using (school_id = public.my_school_id() and public.is_school_admin());
-- No insert, update or delete rules: cards change only through the functions below.
revoke all on public.card_token from anon;
revoke insert, update, delete, truncate on public.card_token from authenticated;

-- ---------- Making tokens ----------

-- 24 letters from ABCDEFGHJKMNPQRSTUVWXYZ23456789 (31 letters, no O/0, I/1/L look-alikes).
-- Each letter comes from one random byte; bytes 248 to 255 are thrown away so that every
-- letter has exactly the same chance (248 = 8 x 31).
create function platform.new_card_token() returns text
language plpgsql volatile set search_path = '' as $$
declare
  v_letters constant text := 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  v_token text := '';
  v_bytes bytea;
  v_byte int;
  i int;
begin
  while length(v_token) < 24 loop
    v_bytes := extensions.gen_random_bytes(32);
    for i in 0 .. 31 loop
      v_byte := get_byte(v_bytes, i);
      if v_byte < 248 and length(v_token) < 24 then
        v_token := v_token || substr(v_letters, (v_byte % 31) + 1, 1);
      end if;
    end loop;
  end loop;
  return v_token;
end $$;

-- Makes a card for one student (tokens are unique; on the near-impossible clash, try again).
create function platform.issue_card(p_school_id uuid, p_student_id uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid;
begin
  loop
    begin
      insert into public.card_token (school_id, student_id, token, issued_by)
      values (p_school_id, p_student_id, platform.new_card_token(), auth.uid())
      returning id into v_id;
      return v_id;
    exception when unique_violation then
      -- A second active card for this student is refused for real; only a token clash retries.
      if exists (select 1 from public.card_token where student_id = p_student_id and status = 'active') then
        raise exception 'This student already has a working card.' using errcode = 'unique_violation';
      end if;
    end;
  end loop;
end $$;

-- ---------- What admins do ----------

-- Cards for every student at school who has no working card yet. Returns how many.
create function public.cards_issue_missing() returns int
language plpgsql security definer set search_path = '' as $$
declare
  v_me public.school_member := platform.require_admin();
  v_student uuid;
  v_count int := 0;
begin
  for v_student in
    select s.id from public.student s
    where s.school_id = v_me.school_id and s.status = 'active'
      and not exists (select 1 from public.card_token c where c.student_id = s.id and c.status = 'active')
    order by s.admission_no
  loop
    perform platform.issue_card(v_me.school_id, v_student);
    v_count := v_count + 1;
  end loop;
  if v_count > 0 then
    perform platform.record_log(v_me.school_id, 'cards_issued', null, jsonb_build_object('count', v_count));
  end if;
  return v_count;
end $$;

-- A card for one student who has none (for example a new student).
create function public.card_issue(p_student_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_me public.school_member := platform.require_admin();
  v_name text;
begin
  select full_name into v_name from public.student
   where id = p_student_id and school_id = v_me.school_id and status = 'active';
  if v_name is null then
    raise exception 'Student not found.' using errcode = 'no_data_found';
  end if;
  perform platform.issue_card(v_me.school_id, p_student_id);
  perform platform.record_log(v_me.school_id, 'card_issued', v_name, jsonb_build_object('student_id', p_student_id));
end $$;

-- Lost, damaged or stolen (FR-4.4): the old card is blocked in the same step as the new one is made,
-- so there is never a moment when both work, nor a moment when the student has none.
create function public.card_reissue(p_student_id uuid, p_reason text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_me public.school_member := platform.require_admin();
  v_name text;
begin
  if p_reason not in ('lost', 'damaged', 'stolen', 'other') then
    raise exception 'Choose why the card is being replaced.' using errcode = 'check_violation';
  end if;
  select full_name into v_name from public.student
   where id = p_student_id and school_id = v_me.school_id and status = 'active';
  if v_name is null then
    raise exception 'Student not found.' using errcode = 'no_data_found';
  end if;
  update public.card_token set status = 'blocked', blocked_at = now(), blocked_reason = p_reason
   where student_id = p_student_id and status = 'active';
  perform platform.issue_card(v_me.school_id, p_student_id);
  perform platform.record_log(v_me.school_id, 'card_reissued', v_name,
    jsonb_build_object('student_id', p_student_id, 'reason', p_reason));
end $$;

-- The cards to print, with what goes on them. Marks them printed and writes one audit line.
-- p_which: 'all' (every working card), 'class' (p_class_id), 'unprinted', or 'student' (p_student_id).
create function public.cards_for_print(p_which text, p_class_id uuid, p_student_id uuid)
returns table (card_id uuid, token text, student_id uuid, full_name text, admission_no text,
               class_label text, photo_path text)
language plpgsql security definer set search_path = '' as $$
declare
  v_me public.school_member := platform.require_admin();
  v_ids uuid[];
  v_label text;
begin
  if p_which not in ('all', 'class', 'unprinted', 'student') then
    raise exception 'Choose which cards to print.' using errcode = 'check_violation';
  end if;
  select coalesce(array_agg(c.id), '{}') into v_ids
  from public.card_token c
  join public.student s on s.id = c.student_id
  where c.school_id = v_me.school_id and c.status = 'active' and s.status = 'active'
    and (p_which <> 'class' or s.class_id = p_class_id)
    and (p_which <> 'unprinted' or c.printed_at is null)
    and (p_which <> 'student' or s.id = p_student_id);

  if cardinality(v_ids) > 0 then
    update public.card_token set printed_at = now() where id = any (v_ids);
    v_label := case p_which
      when 'class' then (select public.class_label(k.level, k.arm) from public.class k
                         where k.id = p_class_id and k.school_id = v_me.school_id)
      when 'student' then (select p.full_name from public.student p where p.id = p_student_id)
      when 'unprinted' then 'cards not printed before'
      else 'every class' end;
    perform platform.record_log(v_me.school_id, 'cards_printed', v_label,
      jsonb_build_object('count', cardinality(v_ids), 'which', p_which));
  end if;

  return query
    select c.id, c.token, s.id, s.full_name, s.admission_no, public.class_label(cl.level, cl.arm), s.photo_path
    from public.card_token c
    join public.student s on s.id = c.student_id
    left join public.class cl on cl.id = s.class_id
    where c.id = any (v_ids)
    order by cl.level nulls last, cl.arm, s.full_name;
end $$;

-- Card counts for the ID cards page (no tokens).
create function public.cards_summary()
returns table (students int, with_card int, without_card int, not_printed int)
language sql stable security definer set search_path = '' as $$
  select count(*)::int,
         count(c.id)::int,
         (count(*) - count(c.id))::int,
         count(c.id) filter (where c.printed_at is null)::int
  from public.student s
  left join public.card_token c on c.student_id = s.id and c.status = 'active'
  where s.school_id = (platform.require_admin()).school_id and s.status = 'active'
$$;

-- A student's card history (no tokens), for their record page.
create function public.card_history(p_student_id uuid)
returns table (id uuid, status text, issued_at timestamptz, printed_at timestamptz,
               blocked_at timestamptz, blocked_reason text)
language sql stable security definer set search_path = '' as $$
  select c.id, c.status, c.issued_at, c.printed_at, c.blocked_at, c.blocked_reason
  from public.card_token c
  where c.student_id = p_student_id and c.school_id = (platform.require_admin()).school_id
  order by c.issued_at desc
$$;

-- Demo cards (server secret key only; npm run demo:students).
create function public.platform_seed_cards(p_subdomain text) returns int
language plpgsql security definer set search_path = '' as $$
declare
  v_school uuid := (select id from platform.schools where subdomain = p_subdomain);
  v_student uuid;
  v_count int := 0;
begin
  for v_student in
    select s.id from public.student s
    where s.school_id = v_school and s.status = 'active'
      and not exists (select 1 from public.card_token c where c.student_id = s.id and c.status = 'active')
  loop
    perform platform.issue_card(v_school, v_student);
    v_count := v_count + 1;
  end loop;
  return v_count;
end $$;

-- ---------- Who may call what ----------

revoke all on function platform.card_token_guard() from public, anon, authenticated;
revoke all on function platform.new_card_token() from public, anon, authenticated;
revoke all on function platform.issue_card(uuid, uuid) from public, anon, authenticated;

revoke all on function public.cards_issue_missing() from public, anon;
revoke all on function public.card_issue(uuid) from public, anon;
revoke all on function public.card_reissue(uuid, text) from public, anon;
revoke all on function public.cards_for_print(text, uuid, uuid) from public, anon;
revoke all on function public.cards_summary() from public, anon;
revoke all on function public.card_history(uuid) from public, anon;
revoke all on function public.platform_seed_cards(text) from public, anon, authenticated;

grant execute on function public.cards_issue_missing() to authenticated;
grant execute on function public.card_issue(uuid) to authenticated;
grant execute on function public.card_reissue(uuid, text) to authenticated;
grant execute on function public.cards_for_print(text, uuid, uuid) to authenticated;
grant execute on function public.cards_summary() to authenticated;
grant execute on function public.card_history(uuid) to authenticated;
grant execute on function public.platform_seed_cards(text) to service_role;
