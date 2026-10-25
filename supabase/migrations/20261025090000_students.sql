-- Stage 4: school years, classes, students, parents and guardians, and spreadsheet import.
--
-- Children's data (CLAUDE.md rule 4, NDPA 2023): only what the PRD asks for (FR-3.1, FR-3.2),
-- and every look at a full student or parent record goes through student_view() or
-- guardian_view(), which write the audit row themselves.
-- Who sees what (PRD 6.2 role table):
--   proprietor and school admins  their whole school
--   teachers                      students in the classes they lead, never parents' details
--   parents                       their own children only (FR-8.6)
--   students                      themselves only (FR-9.3)
--   gate officers                 nothing yet (their search comes with the gate, Stage 6)
-- Nothing is ever deleted (FR-3.8): a student's status changes instead.
-- Every link between rows carries school_id too, so rows of two schools can never be joined.

create type public.class_level as enum ('jss1', 'jss2', 'jss3', 'ss1', 'ss2', 'ss3');
create type public.student_status as enum ('active', 'graduated', 'withdrawn', 'transferred');

-- ---------- School years, terms and classes (FR-15.2, FR-15.3) ----------

create table public.academic_year (
  id          uuid primary key default gen_random_uuid(),
  school_id   uuid not null references platform.schools (id),
  name        text not null,                         -- 2026/2027
  starts_on   date not null,
  ends_on     date not null,
  is_current  boolean not null default false,
  created_at  timestamptz not null default now(),
  unique (school_id, id),
  constraint academic_year_name  unique (school_id, name),
  constraint academic_year_format check (name ~ '^[0-9]{4}/[0-9]{4}$'),
  constraint academic_year_dates check (ends_on > starts_on)
);
create unique index academic_year_one_current on public.academic_year (school_id) where is_current;

create table public.term (
  id                uuid primary key default gen_random_uuid(),
  school_id         uuid not null,
  academic_year_id  uuid not null,
  number            smallint not null,               -- 1, 2, 3: First, Second, Third term
  starts_on         date not null,
  ends_on           date not null,
  foreign key (school_id, academic_year_id) references public.academic_year (school_id, id) on delete cascade,
  constraint term_number unique (academic_year_id, number),
  constraint term_number_range check (number between 1 and 3),
  constraint term_dates check (ends_on > starts_on)
);

create table public.class (
  id                uuid primary key default gen_random_uuid(),
  school_id         uuid not null,
  academic_year_id  uuid not null,
  level             public.class_level not null,
  arm               text not null,                   -- A, B, Gold ...
  class_teacher_id  uuid,
  created_at        timestamptz not null default now(),
  unique (school_id, id),
  foreign key (school_id, academic_year_id) references public.academic_year (school_id, id),
  foreign key (school_id, class_teacher_id) references public.school_member (school_id, user_id),
  constraint class_arm_format check (arm ~ '^[A-Za-z0-9]{1,10}$'),
  constraint class_unique unique (academic_year_id, level, arm)
);

-- "JSS 1A", "SS 2 Gold": how a class is written everywhere.
create function public.class_label(p_level public.class_level, p_arm text) returns text
language sql immutable set search_path = '' as $$
  select upper(regexp_replace(p_level::text, '([a-z]+)([0-9])', '\1 \2'))
         || case when length(p_arm) = 1 then p_arm else ' ' || p_arm end
$$;

-- ---------- Students (FR-3.1) ----------

create table public.student (
  id              uuid primary key default gen_random_uuid(),
  school_id       uuid not null references platform.schools (id),
  admission_no    text not null,
  full_name       text not null,
  class_id        uuid,
  gender          text,
  date_of_birth   date,
  admission_date  date,
  status          public.student_status not null default 'active',
  photo_path      text,                               -- private storage; short-lived links only
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  unique (school_id, id),
  foreign key (school_id, class_id) references public.class (school_id, id),
  constraint student_admission_no  check (admission_no ~ '^[A-Za-z0-9/._-]{1,30}$'),
  constraint student_name_length   check (length(btrim(full_name)) between 2 and 120),
  constraint student_gender        check (gender in ('female', 'male')),
  constraint student_birth_date    check (date_of_birth between date '1990-01-01' and current_date),
  constraint student_photo_folder  check (photo_path is null or photo_path like school_id::text || '/%')
);
-- Admission numbers are unique within a school, whatever their capitals.
create unique index student_admission_unique on public.student (school_id, upper(admission_no));
create index student_by_class on public.student (school_id, class_id);
create index student_by_name on public.student (school_id, lower(full_name));

-- ---------- Parents and guardians (FR-3.2, FR-3.3) ----------

create table public.guardian (
  id              uuid primary key default gen_random_uuid(),
  school_id       uuid not null references platform.schools (id),
  full_name       text not null,
  phone           text not null,                      -- +234XXXXXXXXXX, required (FR-3.2)
  email           text,
  address         text,
  consent_on      date,                               -- NDPA: when consent was given ...
  consent_method  text,                               -- ... and how (paper form, WhatsApp, in person)
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  unique (school_id, id),
  -- One parent card per phone number, so brothers and sisters share it.
  constraint guardian_phone_unique  unique (school_id, phone),
  constraint guardian_name_length   check (length(btrim(full_name)) between 2 and 120),
  constraint guardian_phone_format  check (phone ~ '^\+234[0-9]{10}$'),
  constraint guardian_email_format  check (email ~ '^[^\s@]+@[^\s@]+\.[^\s@]+$'),
  constraint guardian_address       check (length(address) <= 300),
  constraint guardian_consent       check ((consent_on is null) = (consent_method is null)),
  constraint guardian_consent_date  check (consent_on <= current_date),
  constraint guardian_consent_how   check (length(consent_method) between 2 and 60)
);

create table public.student_guardian (
  school_id     uuid not null,
  student_id    uuid not null,
  guardian_id   uuid not null,
  relationship  text not null,                        -- mother, father, aunt, guardian ...
  is_primary    boolean not null default false,       -- the main contact
  created_at    timestamptz not null default now(),
  primary key (student_id, guardian_id),
  foreign key (school_id, student_id)  references public.student (school_id, id),
  foreign key (school_id, guardian_id) references public.guardian (school_id, id),
  constraint student_guardian_relationship check (length(btrim(relationship)) between 2 and 30)
);
create unique index student_guardian_one_primary on public.student_guardian (student_id) where is_primary;
create index student_guardian_by_guardian on public.student_guardian (school_id, guardian_id);

-- Parent and student sign-in accounts point at their own school's record (DECISIONS, Stage 2).
alter table public.school_member
  add foreign key (school_id, guardian_id) references public.guardian (school_id, id),
  add foreign key (school_id, student_id)  references public.student (school_id, id),
  add constraint school_member_family_link check (
    (guardian_id is null or role = 'parent') and (student_id is null or role = 'student'));
create unique index school_member_one_login_per_guardian on public.school_member (guardian_id) where guardian_id is not null;
create unique index school_member_one_login_per_student  on public.school_member (student_id)  where student_id is not null;

-- ---------- Who may see which students ----------

-- Classes the signed-in teacher leads.
create function public.my_class_ids() returns uuid[]
language sql stable security definer set search_path = '' as $$
  select coalesce(array_agg(c.id), '{}')
  from public.class c, public.my_membership() m
  where m.role = 'teacher' and c.school_id = m.school_id and c.class_teacher_id = m.user_id
$$;

-- The signed-in parent's children, or the signed-in student themselves.
create function public.my_family_student_ids() returns uuid[]
language sql stable security definer set search_path = '' as $$
  select coalesce(array_agg(x.id), '{}') from (
    select sg.student_id as id
      from public.my_membership() m
      join public.student_guardian sg on sg.guardian_id = m.guardian_id and sg.school_id = m.school_id
     where m.role = 'parent'
    union
    select m.student_id from public.my_membership() m where m.role = 'student' and m.student_id is not null
  ) x
$$;

alter table public.academic_year    enable row level security;
alter table public.term             enable row level security;
alter table public.class            enable row level security;
alter table public.student          enable row level security;
alter table public.guardian         enable row level security;
alter table public.student_guardian enable row level security;

-- Years, terms and classes hold no personal data: everyone at the school may read them.
create policy academic_year_read on public.academic_year for select to authenticated
  using (school_id = public.my_school_id());
create policy academic_year_admin on public.academic_year for all to authenticated
  using (school_id = public.my_school_id() and public.is_school_admin())
  with check (school_id = public.my_school_id() and public.is_school_admin());

create policy term_read on public.term for select to authenticated
  using (school_id = public.my_school_id());
create policy term_admin on public.term for all to authenticated
  using (school_id = public.my_school_id() and public.is_school_admin())
  with check (school_id = public.my_school_id() and public.is_school_admin());

create policy class_read on public.class for select to authenticated
  using (school_id = public.my_school_id());
create policy class_admin on public.class for all to authenticated
  using (school_id = public.my_school_id() and public.is_school_admin())
  with check (school_id = public.my_school_id() and public.is_school_admin());

create policy student_read on public.student for select to authenticated
  using (school_id = public.my_school_id() and (
    public.is_school_admin()
    or class_id = any (public.my_class_ids())
    or id = any (public.my_family_student_ids())));
create policy student_add on public.student for insert to authenticated
  with check (school_id = public.my_school_id() and public.is_school_admin());
create policy student_change on public.student for update to authenticated
  using (school_id = public.my_school_id() and public.is_school_admin())
  with check (school_id = public.my_school_id() and public.is_school_admin());

create policy guardian_read on public.guardian for select to authenticated
  using (school_id = public.my_school_id()
    and (public.is_school_admin() or id = (public.my_membership()).guardian_id));
create policy guardian_add on public.guardian for insert to authenticated
  with check (school_id = public.my_school_id() and public.is_school_admin());
create policy guardian_change on public.guardian for update to authenticated
  using (school_id = public.my_school_id() and public.is_school_admin())
  with check (school_id = public.my_school_id() and public.is_school_admin());

-- A wrong link can be removed (that is an edit, logged); the records themselves stay.
create policy student_guardian_read on public.student_guardian for select to authenticated
  using (school_id = public.my_school_id()
    and (public.is_school_admin() or guardian_id = (public.my_membership()).guardian_id));
create policy student_guardian_admin on public.student_guardian for all to authenticated
  using (school_id = public.my_school_id() and public.is_school_admin())
  with check (school_id = public.my_school_id() and public.is_school_admin());

-- Nobody deletes a student or parent record (FR-3.8); a class or year only while unused.
revoke delete, truncate on public.student, public.guardian from anon, authenticated;
revoke truncate on public.academic_year, public.term, public.class, public.student_guardian from anon, authenticated;
revoke all on public.academic_year, public.term, public.class, public.student, public.guardian,
  public.student_guardian from anon;

-- ---------- The audit log: every change, and every look at a full record ----------

create function platform.record_log(p_school_id uuid, p_action text, p_target_name text, p_details jsonb default '{}')
returns void language sql security definer set search_path = '' as $$
  insert into public.audit_log (school_id, actor_id, actor_name, action, target_name, details)
  values (p_school_id, auth.uid(),
          (select full_name from public.school_member where user_id = auth.uid()),
          p_action, p_target_name, coalesce(p_details, '{}'))
$$;

create function platform.log_record_change() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_row jsonb := to_jsonb(coalesce(new, old));
  v_school uuid := (v_row ->> 'school_id')::uuid;
  v_action text;
  v_name text;
  v_details jsonb := '{}';
begin
  -- An import writes one summary line instead of hundreds.
  if current_setting('wardwise.importing', true) = 'on' then return null; end if;

  if tg_table_name = 'student' then
    v_name := new.full_name;
    v_details := jsonb_build_object('student_id', new.id, 'admission_no', new.admission_no);
    v_action := case
      when tg_op = 'INSERT' then 'student_added'
      when old.status is distinct from new.status then 'student_status_changed'
      when old.photo_path is distinct from new.photo_path then 'student_photo_changed'
      else 'student_updated' end;
    if v_action = 'student_status_changed' then
      v_details := v_details || jsonb_build_object('from', old.status, 'to', new.status);
    end if;
  elsif tg_table_name = 'guardian' then
    v_name := new.full_name;
    v_details := jsonb_build_object('guardian_id', new.id);
    v_action := case
      when tg_op = 'INSERT' then 'guardian_added'
      when old.consent_on is distinct from new.consent_on then 'guardian_consent_recorded'
      else 'guardian_updated' end;
  elsif tg_table_name = 'student_guardian' then
    v_name := (select full_name from public.student where id = (v_row ->> 'student_id')::uuid);
    v_details := jsonb_build_object('student_id', v_row ->> 'student_id',
      'guardian', (select full_name from public.guardian where id = (v_row ->> 'guardian_id')::uuid),
      'relationship', v_row ->> 'relationship');
    v_action := case tg_op when 'INSERT' then 'guardian_linked' when 'DELETE' then 'guardian_unlinked'
      else 'guardian_link_updated' end;
  elsif tg_table_name = 'class' then
    v_name := public.class_label((v_row ->> 'level')::public.class_level, v_row ->> 'arm');
    v_action := case tg_op when 'INSERT' then 'class_added' when 'DELETE' then 'class_removed'
      else 'class_updated' end;
  elsif tg_table_name = 'academic_year' then
    v_name := v_row ->> 'name';
    v_action := case tg_op when 'INSERT' then 'school_year_added' when 'DELETE' then 'school_year_removed'
      else 'school_year_updated' end;
  end if;
  perform platform.record_log(v_school, v_action, v_name, v_details);
  return null;
end $$;

create trigger student_logged after insert or update on public.student
  for each row execute function platform.log_record_change();
create trigger guardian_logged after insert or update on public.guardian
  for each row execute function platform.log_record_change();
create trigger student_guardian_logged after insert or update or delete on public.student_guardian
  for each row execute function platform.log_record_change();
create trigger class_logged after insert or update or delete on public.class
  for each row execute function platform.log_record_change();
create trigger academic_year_logged after insert or update or delete on public.academic_year
  for each row execute function platform.log_record_change();

create function platform.touch_updated_at() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end $$;
create trigger student_touched before update on public.student
  for each row execute function platform.touch_updated_at();
create trigger guardian_touched before update on public.guardian
  for each row execute function platform.touch_updated_at();

-- ---------- Helpers ----------

-- Nigerian phone numbers as typed (0803 123 4567, 234803..., +234 803...) -> +2348031234567.
create function public.normalise_phone(p text) returns text
language sql immutable set search_path = '' as $$
  select case
    when d ~ '^0[789][01][0-9]{8}$'    then '+234' || substr(d, 2)
    when d ~ '^234[789][01][0-9]{8}$'  then '+' || d
    when d ~ '^[789][01][0-9]{8}$'     then '+234' || d
  end
  from (select regexp_replace(coalesce(p, ''), '[^0-9]', '', 'g') as d) x
$$;

create function platform.require_admin() returns public.school_member
language plpgsql stable security definer set search_path = '' as $$
declare
  v_me public.school_member := public.my_membership();
begin
  if v_me.user_id is null or v_me.role not in ('proprietor', 'school_admin') then
    raise exception 'Only the proprietor or a school admin can do this.' using errcode = 'insufficient_privilege';
  end if;
  return v_me;
end $$;

-- ---------- Looking at a full record (always logged; CLAUDE.md rule 4) ----------

create function public.student_view(p_student_id uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_me public.school_member := platform.require_admin();
  v_s public.student;
  v_result jsonb;
begin
  select * into v_s from public.student where id = p_student_id and school_id = v_me.school_id;
  if v_s.id is null then
    raise exception 'Student not found.' using errcode = 'no_data_found';
  end if;
  select to_jsonb(v_s) || jsonb_build_object(
    'class_label', (select public.class_label(c.level, c.arm) from public.class c where c.id = v_s.class_id),
    'login', (select jsonb_build_object('user_id', m.user_id, 'status', m.status)
                from public.school_member m where m.student_id = v_s.id),
    'guardians', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', g.id, 'full_name', g.full_name, 'phone', g.phone, 'email', g.email,
        'relationship', sg.relationship, 'is_primary', sg.is_primary,
        'consent_on', g.consent_on, 'consent_method', g.consent_method)
        order by sg.is_primary desc, g.full_name)
      from public.student_guardian sg join public.guardian g on g.id = sg.guardian_id
      where sg.student_id = v_s.id), '[]'))
  into v_result;
  perform platform.record_log(v_me.school_id, 'student_viewed', v_s.full_name,
    jsonb_build_object('student_id', v_s.id));
  return v_result;
end $$;

create function public.guardian_view(p_guardian_id uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_me public.school_member := platform.require_admin();
  v_g public.guardian;
  v_result jsonb;
begin
  select * into v_g from public.guardian where id = p_guardian_id and school_id = v_me.school_id;
  if v_g.id is null then
    raise exception 'Parent not found.' using errcode = 'no_data_found';
  end if;
  select to_jsonb(v_g) || jsonb_build_object(
    'login', (select jsonb_build_object('user_id', m.user_id, 'status', m.status)
                from public.school_member m where m.guardian_id = v_g.id),
    'children', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', s.id, 'full_name', s.full_name, 'admission_no', s.admission_no, 'status', s.status,
        'class_label', public.class_label(c.level, c.arm),
        'relationship', sg.relationship, 'is_primary', sg.is_primary)
        order by s.full_name)
      from public.student_guardian sg
      join public.student s on s.id = sg.student_id
      left join public.class c on c.id = s.class_id
      where sg.guardian_id = v_g.id), '[]'))
  into v_result;
  perform platform.record_log(v_me.school_id, 'guardian_viewed', v_g.full_name,
    jsonb_build_object('guardian_id', v_g.id));
  return v_result;
end $$;

-- ---------- Finding students (FR-3.5): name, admission number, class or a parent's phone ----------

create function public.students_find(p_query text, p_class_id uuid, p_status public.student_status)
returns table (id uuid, admission_no text, full_name text, class_id uuid, class_label text,
               status public.student_status, photo_path text)
language plpgsql stable security definer set search_path = '' as $$
declare
  v_me public.school_member := platform.require_admin();
  v_q text := nullif(btrim(coalesce(p_query, '')), '');
  v_phone text := public.normalise_phone(v_q);
begin
  return query
    select s.id, s.admission_no, s.full_name, s.class_id, public.class_label(c.level, c.arm),
           s.status, s.photo_path
    from public.student s
    left join public.class c on c.id = s.class_id
    where s.school_id = v_me.school_id
      and (p_class_id is null or s.class_id = p_class_id)
      and (p_status is null or s.status = p_status)
      and (v_q is null
           or s.full_name ilike '%' || v_q || '%'
           or upper(s.admission_no) = upper(v_q)
           or upper(s.admission_no) like upper(v_q) || '%'
           or (v_phone is not null and exists (
                 select 1 from public.student_guardian sg join public.guardian g on g.id = sg.guardian_id
                 where sg.student_id = s.id and g.phone = v_phone)))
    order by c.level nulls last, c.arm, s.full_name
    limit 300;
end $$;

-- ---------- Linking a parent: an existing card (same phone) or a new one ----------

create function public.guardian_link(
  p_student_id uuid, p_full_name text, p_phone text, p_email text, p_relationship text, p_is_primary boolean)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_me public.school_member := platform.require_admin();
  v_phone text := public.normalise_phone(p_phone);
  v_guardian uuid;
begin
  if not exists (select 1 from public.student where id = p_student_id and school_id = v_me.school_id) then
    raise exception 'Student not found.' using errcode = 'no_data_found';
  end if;
  if v_phone is null then
    raise exception 'Enter a Nigerian phone number, such as 0803 123 4567.' using errcode = 'check_violation';
  end if;
  select id into v_guardian from public.guardian where school_id = v_me.school_id and phone = v_phone;
  if v_guardian is null then
    insert into public.guardian (school_id, full_name, phone, email)
    values (v_me.school_id, btrim(p_full_name), v_phone, nullif(lower(btrim(p_email)), ''))
    returning id into v_guardian;
  end if;
  if exists (select 1 from public.student_guardian where student_id = p_student_id and guardian_id = v_guardian) then
    raise exception 'This parent is already linked to this student.' using errcode = 'unique_violation';
  end if;
  -- The first parent linked is the main contact; a new main contact replaces the old one.
  if p_is_primary or not exists (select 1 from public.student_guardian where student_id = p_student_id) then
    update public.student_guardian set is_primary = false where student_id = p_student_id and is_primary;
    p_is_primary := true;
  end if;
  insert into public.student_guardian (school_id, student_id, guardian_id, relationship, is_primary)
  values (v_me.school_id, p_student_id, v_guardian, lower(btrim(p_relationship)), p_is_primary);
  return v_guardian;
end $$;

-- ---------- Spreadsheet import (FR-3.4): check every row, then save all or nothing ----------
--
-- Rows come from the app as JSON objects (already read from Excel or CSV in the browser):
--   admission_no, full_name, class, gender, date_of_birth, admission_date,
--   p1_name, p1_relationship, p1_phone, p1_email, p2_name, p2_relationship, p2_phone, p2_email
-- Dates arrive as YYYY-MM-DD. "row" is the spreadsheet row number, for the error report.
-- With p_save = false nothing is saved: the app shows the problems first.
create function public.students_import(p_rows jsonb, p_file_name text, p_save boolean)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_me public.school_member := platform.require_admin();
  v_year uuid;
  v_errors jsonb := '[]';
  v_row jsonb;
  v_n int;
  v_class uuid;
  v_dob date;
  v_adm date;
  v_seen_adm text[] := '{}';
  v_phone text;
  v_names jsonb := '{}';    -- phone -> name, so one phone always means one parent
  v_student uuid;
  v_guardian uuid;
  v_students int := 0;
  v_new_guardians int := 0;
  p text;
  e text;
begin
  if jsonb_typeof(p_rows) <> 'array' or jsonb_array_length(p_rows) = 0 then
    return jsonb_build_object('errors', jsonb_build_array(jsonb_build_object('row', 0,
      'message', 'The file has no student rows.')));
  end if;
  if jsonb_array_length(p_rows) > 2000 then
    return jsonb_build_object('errors', jsonb_build_array(jsonb_build_object('row', 0,
      'message', 'The file has more than 2,000 rows. Split it into smaller files.')));
  end if;
  select id into v_year from public.academic_year where school_id = v_me.school_id and is_current;
  if v_year is null then
    return jsonb_build_object('errors', jsonb_build_array(jsonb_build_object('row', 0,
      'message', 'Set up the current school year and its classes first (Classes page).')));
  end if;

  -- 1. Check every row; collect every problem in plain English.
  for v_row in select * from jsonb_array_elements(p_rows) loop
    v_n := coalesce((v_row ->> 'row')::int, 0);
    e := null;

    if coalesce(btrim(v_row ->> 'admission_no'), '') = '' then
      v_errors := v_errors || jsonb_build_object('row', v_n, 'message', 'Admission number is missing.');
    elsif btrim(v_row ->> 'admission_no') !~ '^[A-Za-z0-9/._-]{1,30}$' then
      v_errors := v_errors || jsonb_build_object('row', v_n, 'message',
        format('Admission number "%s" can only use letters, numbers and / . _ -', v_row ->> 'admission_no'));
    elsif upper(btrim(v_row ->> 'admission_no')) = any (v_seen_adm) then
      v_errors := v_errors || jsonb_build_object('row', v_n, 'message',
        format('Admission number %s appears twice in this file.', btrim(v_row ->> 'admission_no')));
    elsif exists (select 1 from public.student where school_id = v_me.school_id
                   and upper(admission_no) = upper(btrim(v_row ->> 'admission_no'))) then
      v_errors := v_errors || jsonb_build_object('row', v_n, 'message',
        format('Admission number %s is already used by a student at your school.', btrim(v_row ->> 'admission_no')));
    end if;
    v_seen_adm := v_seen_adm || upper(btrim(coalesce(v_row ->> 'admission_no', '')));

    if length(btrim(coalesce(v_row ->> 'full_name', ''))) < 2 then
      v_errors := v_errors || jsonb_build_object('row', v_n, 'message', 'Student''s full name is missing.');
    end if;

    select c.id into v_class from public.class c
     where c.school_id = v_me.school_id and c.academic_year_id = v_year
       and upper(replace(public.class_label(c.level, c.arm), ' ', '')) = upper(replace(coalesce(v_row ->> 'class', ''), ' ', ''));
    if v_class is null then
      v_errors := v_errors || jsonb_build_object('row', v_n, 'message', case
        when coalesce(btrim(v_row ->> 'class'), '') = '' then 'Class is missing.'
        else format('Class "%s" doesn''t exist this school year. Add it on the Classes page, or check the spelling (for example JSS 1A).', btrim(v_row ->> 'class')) end);
    end if;

    if coalesce(v_row ->> 'gender', '') not in ('', 'female', 'male') then
      v_errors := v_errors || jsonb_build_object('row', v_n, 'message', 'Gender must be F or M.');
    end if;

    begin
      v_dob := nullif(v_row ->> 'date_of_birth', '')::date;
      if v_dob not between date '1990-01-01' and current_date then
        v_errors := v_errors || jsonb_build_object('row', v_n, 'message', 'Date of birth looks wrong.');
      end if;
    exception when others then
      v_errors := v_errors || jsonb_build_object('row', v_n, 'message', 'Date of birth isn''t a date (use DD/MM/YYYY).');
    end;
    begin
      v_adm := nullif(v_row ->> 'admission_date', '')::date;
      if v_adm > current_date then
        v_errors := v_errors || jsonb_build_object('row', v_n, 'message', 'Admission date is in the future.');
      end if;
    exception when others then
      v_errors := v_errors || jsonb_build_object('row', v_n, 'message', 'Admission date isn''t a date (use DD/MM/YYYY).');
    end;

    foreach p in array array['p1', 'p2'] loop
      if coalesce(btrim(v_row ->> (p || '_name')), '') = '' and coalesce(btrim(v_row ->> (p || '_phone')), '') = '' then
        if p = 'p1' then
          v_errors := v_errors || jsonb_build_object('row', v_n, 'message', 'Parent 1 is missing: every student needs at least one parent or guardian with a phone number.');
        end if;
        continue;
      end if;
      e := case p when 'p1' then 'Parent 1' else 'Parent 2' end;
      v_phone := public.normalise_phone(v_row ->> (p || '_phone'));
      if v_phone is null then
        v_errors := v_errors || jsonb_build_object('row', v_n, 'message',
          format('%s phone "%s" isn''t a Nigerian phone number (for example 0803 123 4567).', e, coalesce(v_row ->> (p || '_phone'), '')));
      end if;
      if length(btrim(coalesce(v_row ->> (p || '_name'), ''))) < 2 then
        v_errors := v_errors || jsonb_build_object('row', v_n, 'message', format('%s name is missing.', e));
      end if;
      if length(btrim(coalesce(v_row ->> (p || '_relationship'), ''))) < 2 then
        v_errors := v_errors || jsonb_build_object('row', v_n, 'message',
          format('%s relationship is missing (for example mother, father, guardian).', e));
      end if;
      if coalesce(v_row ->> (p || '_email'), '') <> '' and v_row ->> (p || '_email') !~ '^[^\s@]+@[^\s@]+\.[^\s@]+$' then
        v_errors := v_errors || jsonb_build_object('row', v_n, 'message', format('%s email doesn''t look right.', e));
      end if;
      -- One phone number, one person: the same phone with two different names is a mistake.
      if v_phone is not null then
        if v_names ? v_phone and lower(v_names ->> v_phone) <> lower(btrim(v_row ->> (p || '_name'))) then
          v_errors := v_errors || jsonb_build_object('row', v_n, 'message',
            format('%s phone %s is used earlier in the file for "%s". One phone number must belong to one parent.',
              e, v_row ->> (p || '_phone'), v_names ->> v_phone));
        end if;
        v_names := v_names || jsonb_build_object(v_phone, btrim(v_row ->> (p || '_name')));
      end if;
    end loop;
    if public.normalise_phone(v_row ->> 'p1_phone') is not null
       and public.normalise_phone(v_row ->> 'p1_phone') = public.normalise_phone(v_row ->> 'p2_phone') then
      v_errors := v_errors || jsonb_build_object('row', v_n, 'message', 'Parent 1 and Parent 2 have the same phone number.');
    end if;
  end loop;

  if jsonb_array_length(v_errors) > 0 or not p_save then
    return jsonb_build_object('errors', v_errors, 'rows', jsonb_array_length(p_rows));
  end if;

  -- 2. Everything is right: save it all. Any failure here undoes the whole import.
  perform set_config('wardwise.importing', 'on', true);
  for v_row in select * from jsonb_array_elements(p_rows) loop
    select c.id into v_class from public.class c
     where c.school_id = v_me.school_id and c.academic_year_id = v_year
       and upper(replace(public.class_label(c.level, c.arm), ' ', '')) = upper(replace(v_row ->> 'class', ' ', ''));
    insert into public.student (school_id, admission_no, full_name, class_id, gender, date_of_birth, admission_date)
    values (v_me.school_id, btrim(v_row ->> 'admission_no'), btrim(v_row ->> 'full_name'), v_class,
            nullif(v_row ->> 'gender', ''), nullif(v_row ->> 'date_of_birth', '')::date,
            nullif(v_row ->> 'admission_date', '')::date)
    returning id into v_student;
    v_students := v_students + 1;

    foreach p in array array['p1', 'p2'] loop
      v_phone := public.normalise_phone(v_row ->> (p || '_phone'));
      continue when v_phone is null;
      select id into v_guardian from public.guardian where school_id = v_me.school_id and phone = v_phone;
      if v_guardian is null then
        insert into public.guardian (school_id, full_name, phone, email)
        values (v_me.school_id, btrim(v_row ->> (p || '_name')), v_phone,
                nullif(lower(btrim(v_row ->> (p || '_email'))), ''))
        returning id into v_guardian;
        v_new_guardians := v_new_guardians + 1;
      end if;
      insert into public.student_guardian (school_id, student_id, guardian_id, relationship, is_primary)
      values (v_me.school_id, v_student, v_guardian, lower(btrim(v_row ->> (p || '_relationship'))), p = 'p1');
    end loop;
  end loop;
  perform set_config('wardwise.importing', 'off', true);

  perform platform.record_log(v_me.school_id, 'students_imported', null, jsonb_build_object(
    'file', left(coalesce(p_file_name, 'spreadsheet'), 120), 'students', v_students, 'new_guardians', v_new_guardians));
  return jsonb_build_object('errors', '[]'::jsonb, 'students', v_students, 'new_guardians', v_new_guardians);
end $$;

-- ---------- Parent and student sign-in accounts ----------

-- Parents and students may now be managed by the proprietor and school admins,
-- but only through people_add_family (their account must point at their record).
create or replace function public.can_manage_role(p_actor public.school_role, p_target public.school_role) returns boolean
language sql immutable set search_path = '' as $$
  select case p_actor
    when 'proprietor'   then p_target in ('school_admin', 'teacher', 'gate_officer', 'parent', 'student')
    when 'school_admin' then p_target in ('teacher', 'gate_officer', 'parent', 'student')
    else false
  end
$$;

create or replace function public.people_check_add(p_role public.school_role) returns void
language plpgsql stable security definer set search_path = '' as $$
declare
  v_me public.school_member := platform.require_people_manager();
begin
  if not public.can_manage_role(v_me.role, p_role) then
    raise exception 'You cannot add this kind of account.' using errcode = 'insufficient_privilege';
  end if;
end $$;

-- Staff accounts only; parent and student logins are given from their record.
create or replace function public.people_add(
  p_user_id uuid, p_full_name text, p_email text, p_phone text, p_role public.school_role)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_me public.school_member := platform.require_people_manager();
begin
  if p_role in ('parent', 'student') or not public.can_manage_role(v_me.role, p_role) then
    raise exception 'You cannot add this kind of account.' using errcode = 'insufficient_privilege';
  end if;
  perform platform.check_new_account(p_user_id);
  insert into public.school_member (school_id, user_id, full_name, email, phone, role, created_by)
  values (v_me.school_id, p_user_id, btrim(p_full_name), nullif(lower(btrim(p_email)), ''),
          nullif(btrim(p_phone), ''), p_role, v_me.user_id);
  perform platform.school_log(v_me.school_id, 'account_added', p_user_id, jsonb_build_object('role', p_role));
end $$;

-- Staff can't be turned into parents or students, nor the other way round.
create or replace function public.people_set_role(p_user_id uuid, p_role public.school_role) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_me public.school_member := platform.require_people_manager();
  v_target public.school_member := platform.manageable_member(v_me, p_user_id);
begin
  if not public.can_manage_role(v_me.role, p_role) or p_role in ('parent', 'student')
     or v_target.role in ('parent', 'student') then
    raise exception 'You cannot give this role.' using errcode = 'insufficient_privilege';
  end if;
  if v_target.role = p_role then return; end if;
  update public.school_member set role = p_role, updated_at = now() where user_id = p_user_id;
  perform platform.school_log(v_me.school_id, 'role_changed', p_user_id,
    jsonb_build_object('from', v_target.role, 'to', p_role));
end $$;

-- Step 1 (before the app creates the sign-in account): may I give this record a login?
-- Returns the name and phone for the new account.
create function public.family_login_check(p_role public.school_role, p_record_id uuid)
returns table (full_name text, phone text, email text)
language plpgsql stable security definer set search_path = '' as $$
declare
  v_me public.school_member := platform.require_people_manager();
begin
  if p_role = 'parent' then
    if exists (select 1 from public.school_member where guardian_id = p_record_id) then
      raise exception 'This parent already has a login.' using errcode = 'unique_violation';
    end if;
    return query select g.full_name, g.phone, g.email from public.guardian g
      where g.id = p_record_id and g.school_id = v_me.school_id;
  elsif p_role = 'student' then
    if exists (select 1 from public.school_member where student_id = p_record_id) then
      raise exception 'This student already has a login.' using errcode = 'unique_violation';
    end if;
    return query select s.full_name, null::text, null::text from public.student s
      where s.id = p_record_id and s.school_id = v_me.school_id and s.status = 'active';
  else
    raise exception 'Only parents and students get a login here.' using errcode = 'insufficient_privilege';
  end if;
end $$;

-- Step 2: attach the newly created sign-in account to the record.
create function public.people_add_family(
  p_user_id uuid, p_role public.school_role, p_record_id uuid, p_email text, p_phone text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_me public.school_member := platform.require_people_manager();
  v_name text;
begin
  select full_name into v_name from public.family_login_check(p_role, p_record_id);
  if v_name is null then
    raise exception 'Record not found.' using errcode = 'no_data_found';
  end if;
  perform platform.check_new_account(p_user_id);
  insert into public.school_member
    (school_id, user_id, full_name, email, phone, role, guardian_id, student_id, created_by)
  values (v_me.school_id, p_user_id, v_name, nullif(lower(btrim(p_email)), ''), nullif(btrim(p_phone), ''),
          p_role, case when p_role = 'parent' then p_record_id end,
          case when p_role = 'student' then p_record_id end, v_me.user_id);
  perform platform.school_log(v_me.school_id, 'account_added', p_user_id, jsonb_build_object('role', p_role));
end $$;

-- What a signed-in parent or student may see now: names and classes only.
-- (The portals with attendance, results and fees come in Phase 2.)
create function public.my_family() returns table (student_id uuid, full_name text, class_label text)
language sql stable security definer set search_path = '' as $$
  select s.id, s.full_name, public.class_label(c.level, c.arm)
  from public.student s left join public.class c on c.id = s.class_id
  where s.id = any (public.my_family_student_ids()) and s.status = 'active'
  order by s.full_name
$$;

-- ---------- Student photos: private storage, short-lived links only (PRD 12) ----------
-- Files sit in a folder named after the school. Only the school's admins add or remove them;
-- the app shows them through short-lived links, after the access rules above allowed the student.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('student-photos', 'student-photos', false, 1048576, array['image/webp', 'image/jpeg', 'image/png'])
on conflict (id) do nothing;

create policy student_photos_add on storage.objects for insert to authenticated
  with check (bucket_id = 'student-photos'
    and (storage.foldername(name))[1] = public.my_school_id()::text and public.is_school_admin());
create policy student_photos_change on storage.objects for update to authenticated
  using (bucket_id = 'student-photos'
    and (storage.foldername(name))[1] = public.my_school_id()::text and public.is_school_admin())
  with check (bucket_id = 'student-photos'
    and (storage.foldername(name))[1] = public.my_school_id()::text and public.is_school_admin());
create policy student_photos_remove on storage.objects for delete to authenticated
  using (bucket_id = 'student-photos'
    and (storage.foldername(name))[1] = public.my_school_id()::text and public.is_school_admin());
create policy student_photos_list on storage.objects for select to authenticated
  using (bucket_id = 'student-photos'
    and (storage.foldername(name))[1] = public.my_school_id()::text and public.is_school_admin());

-- ---------- Demo records (server secret key only; npm run demo:students) ----------
-- Sets up the current school year (three terms), JSS 1 to SS 3 with arms A and B, and the
-- given students and parents (same row format as the import). Existing students are kept.
-- The class teacher (by sign-in email) leads JSS 1A. Invented data only (CLAUDE.md rule 6).
create function public.platform_seed_students(p_subdomain text, p_rows jsonb, p_teacher_email text)
returns int language plpgsql security definer set search_path = '' as $$
declare
  v_school uuid;
  v_year uuid;
  v_row jsonb;
  v_class uuid;
  v_student uuid;
  v_guardian uuid;
  v_phone text;
  v_added int := 0;
  p text;
begin
  select id into v_school from platform.schools where subdomain = p_subdomain;
  if v_school is null then
    raise exception 'School not found.' using errcode = 'no_data_found';
  end if;
  perform set_config('wardwise.importing', 'on', true);

  select id into v_year from public.academic_year where school_id = v_school and is_current;
  if v_year is null then
    insert into public.academic_year (school_id, name, starts_on, ends_on, is_current)
    values (v_school, '2026/2027', '2026-09-07', '2027-07-23', true) returning id into v_year;
    insert into public.term (school_id, academic_year_id, number, starts_on, ends_on) values
      (v_school, v_year, 1, '2026-09-07', '2026-12-11'),
      (v_school, v_year, 2, '2027-01-04', '2027-04-02'),
      (v_school, v_year, 3, '2027-04-26', '2027-07-23');
  end if;
  insert into public.class (school_id, academic_year_id, level, arm)
  select v_school, v_year, l, a
  from unnest(enum_range(null::public.class_level)) l cross join unnest(array['A', 'B']) a
  on conflict (academic_year_id, level, arm) do nothing;
  update public.class set class_teacher_id = (
      select m.user_id from public.school_member m join auth.users u on u.id = m.user_id
      where m.school_id = v_school and m.role = 'teacher' and u.email = lower(p_teacher_email))
    where academic_year_id = v_year and level = 'jss1' and arm = 'A';

  for v_row in select * from jsonb_array_elements(p_rows) loop
    continue when exists (select 1 from public.student where school_id = v_school
                          and upper(admission_no) = upper(v_row ->> 'admission_no'));
    select c.id into v_class from public.class c
     where c.academic_year_id = v_year
       and upper(replace(public.class_label(c.level, c.arm), ' ', '')) = upper(replace(v_row ->> 'class', ' ', ''));
    insert into public.student (school_id, admission_no, full_name, class_id, gender, date_of_birth, admission_date)
    values (v_school, v_row ->> 'admission_no', v_row ->> 'full_name', v_class, nullif(v_row ->> 'gender', ''),
            nullif(v_row ->> 'date_of_birth', '')::date, nullif(v_row ->> 'admission_date', '')::date)
    returning id into v_student;
    v_added := v_added + 1;
    foreach p in array array['p1', 'p2'] loop
      v_phone := public.normalise_phone(v_row ->> (p || '_phone'));
      continue when v_phone is null;
      select id into v_guardian from public.guardian where school_id = v_school and phone = v_phone;
      if v_guardian is null then
        insert into public.guardian (school_id, full_name, phone, email, consent_on, consent_method)
        values (v_school, v_row ->> (p || '_name'), v_phone, nullif(v_row ->> (p || '_email'), ''),
                case when v_row ->> 'consent' = 'yes' then date '2026-09-07' end,
                case when v_row ->> 'consent' = 'yes' then 'Signed admission form' end)
        returning id into v_guardian;
      end if;
      insert into public.student_guardian (school_id, student_id, guardian_id, relationship, is_primary)
      values (v_school, v_student, v_guardian, v_row ->> (p || '_relationship'), p = 'p1')
      on conflict do nothing;
    end loop;
  end loop;
  return v_added;
end $$;

-- Links a demo parent or student sign-in account to its record (server secret key only).
create function public.platform_seed_family_login(
  p_subdomain text, p_user_id uuid, p_role public.school_role, p_record_id uuid, p_email text, p_phone text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_school uuid := (select id from platform.schools where subdomain = p_subdomain);
  v_name text;
begin
  v_name := case p_role
    when 'parent'  then (select full_name from public.guardian where id = p_record_id and school_id = v_school)
    when 'student' then (select full_name from public.student  where id = p_record_id and school_id = v_school) end;
  if v_name is null then
    raise exception 'Record not found.' using errcode = 'no_data_found';
  end if;
  insert into public.school_member
    (school_id, user_id, full_name, email, phone, role, guardian_id, student_id, must_change_password)
  values (v_school, p_user_id, v_name, p_email, p_phone, p_role,
          case when p_role = 'parent' then p_record_id end, case when p_role = 'student' then p_record_id end, false)
  on conflict (user_id) do update set status = 'active', updated_at = now();
end $$;

-- ---------- Who may call what ----------

revoke all on function platform.record_log(uuid, text, text, jsonb) from public, anon, authenticated;
revoke all on function platform.log_record_change() from public, anon, authenticated;
revoke all on function platform.touch_updated_at() from public, anon, authenticated;
revoke all on function platform.require_admin() from public, anon, authenticated;

revoke all on function public.class_label(public.class_level, text) from public, anon;
revoke all on function public.my_class_ids() from public, anon;
revoke all on function public.my_family_student_ids() from public, anon;
revoke all on function public.normalise_phone(text) from public, anon;
revoke all on function public.student_view(uuid) from public, anon;
revoke all on function public.guardian_view(uuid) from public, anon;
revoke all on function public.students_find(text, uuid, public.student_status) from public, anon;
revoke all on function public.guardian_link(uuid, text, text, text, text, boolean) from public, anon;
revoke all on function public.students_import(jsonb, text, boolean) from public, anon;
revoke all on function public.family_login_check(public.school_role, uuid) from public, anon;
revoke all on function public.people_add_family(uuid, public.school_role, uuid, text, text) from public, anon;
revoke all on function public.my_family() from public, anon;

grant execute on function public.class_label(public.class_level, text) to authenticated;
grant execute on function public.my_class_ids() to authenticated;
grant execute on function public.my_family_student_ids() to authenticated;
grant execute on function public.normalise_phone(text) to authenticated;
grant execute on function public.student_view(uuid) to authenticated;
grant execute on function public.guardian_view(uuid) to authenticated;
grant execute on function public.students_find(text, uuid, public.student_status) to authenticated;
grant execute on function public.guardian_link(uuid, text, text, text, text, boolean) to authenticated;
grant execute on function public.students_import(jsonb, text, boolean) to authenticated;
grant execute on function public.family_login_check(public.school_role, uuid) to authenticated;
grant execute on function public.people_add_family(uuid, public.school_role, uuid, text, text) to authenticated;
grant execute on function public.my_family() to authenticated;

revoke all on function public.platform_seed_students(text, jsonb, text) from public, anon, authenticated;
revoke all on function public.platform_seed_family_login(text, uuid, public.school_role, uuid, text, text)
  from public, anon, authenticated;
grant execute on function public.platform_seed_students(text, jsonb, text) to service_role;
grant execute on function public.platform_seed_family_login(text, uuid, public.school_role, uuid, text, text)
  to service_role;
