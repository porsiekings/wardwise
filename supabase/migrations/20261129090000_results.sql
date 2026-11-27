-- Step 8 (Stage 10c-8, owner 27 November 2026): academics and results.
--
-- * Each school's grading: CA out of 40 and exam out of 60 to start, WAEC bands A1 to F9, position
--   in class on or off, and whether parents see CA scores during the term.
-- * Subject teachers enter scores for their own subjects and classes (step 6's teaching list); the
--   class teacher writes the comment and the recommendation; the proprietor or an admin writes the
--   principal's comment and publishes. Publishing shows the result to the student and their parents
--   at the same moment, with a push alert to parents (never SMS), and is logged.
-- * All totals, grades, remarks, positions (ties share a place) and term attendance come from one
--   place, platform.result_lines() and platform.result_summaries(), so the screens, the PDF and
--   the tests always agree.

-- ---------- Grading (one row per school) ----------

create table public.grading (
  school_id      uuid primary key references platform.schools (id) on delete cascade,
  ca_max         int not null default 40,
  exam_max       int not null default 60,
  bands          jsonb not null default '[
    {"grade": "A1", "min": 75, "remark": "Excellent"},
    {"grade": "B2", "min": 70, "remark": "Very good"},
    {"grade": "B3", "min": 65, "remark": "Good"},
    {"grade": "C4", "min": 60, "remark": "Credit"},
    {"grade": "C5", "min": 55, "remark": "Credit"},
    {"grade": "C6", "min": 50, "remark": "Credit"},
    {"grade": "D7", "min": 45, "remark": "Pass"},
    {"grade": "E8", "min": 40, "remark": "Pass"},
    {"grade": "F9", "min": 0, "remark": "Fail"}]',
  show_position  boolean not null default true,
  show_ca_early  boolean not null default true,
  updated_at     timestamptz not null default now(),
  constraint grading_split check (ca_max between 0 and 100 and exam_max between 0 and 100 and ca_max + exam_max = 100),
  constraint grading_bands check (jsonb_typeof(bands) = 'array' and jsonb_array_length(bands) between 2 and 15)
);

-- The school's grading, or the defaults when it hasn't been set.
create function platform.grading_of(p_school uuid) returns public.grading
language sql stable security definer set search_path = '' as $$
  select coalesce(
    (select g from public.grading g where g.school_id = p_school),
    row(p_school, 40, 60,
        '[{"grade":"A1","min":75,"remark":"Excellent"},{"grade":"B2","min":70,"remark":"Very good"},{"grade":"B3","min":65,"remark":"Good"},{"grade":"C4","min":60,"remark":"Credit"},{"grade":"C5","min":55,"remark":"Credit"},{"grade":"C6","min":50,"remark":"Credit"},{"grade":"D7","min":45,"remark":"Pass"},{"grade":"E8","min":40,"remark":"Pass"},{"grade":"F9","min":0,"remark":"Fail"}]'::jsonb,
        true, true, now())::public.grading)
$$;

-- The band a total falls in: the highest "min" not above it.
create function platform.band_for(p_bands jsonb, p_total numeric) returns jsonb
language sql immutable set search_path = '' as $$
  select b from jsonb_array_elements(p_bands) b
  where (b ->> 'min')::numeric <= p_total
  order by (b ->> 'min')::numeric desc
  limit 1
$$;

-- ---------- Scores, notes and publishing ----------

create table public.score (
  id          uuid primary key default gen_random_uuid(),
  school_id   uuid not null references platform.schools (id) on delete cascade,
  term_id     uuid not null references public.term (id) on delete cascade,
  class_id    uuid not null,
  subject_id  uuid not null,
  student_id  uuid not null,
  ca          numeric(4, 1),
  exam        numeric(4, 1),
  updated_by  uuid references auth.users (id),
  updated_at  timestamptz not null default clock_timestamp(),
  foreign key (school_id, class_id) references public.class (school_id, id) on delete cascade,
  foreign key (school_id, subject_id) references public.subject (school_id, id) on delete cascade,
  foreign key (school_id, student_id) references public.student (school_id, id) on delete cascade,
  unique (term_id, subject_id, student_id),
  constraint score_values check ((ca is null or ca >= 0) and (exam is null or exam >= 0))
);
create index score_by_class on public.score (term_id, class_id);
create index score_by_student on public.score (student_id, term_id);

create table public.result_note (
  school_id          uuid not null references platform.schools (id) on delete cascade,
  term_id            uuid not null references public.term (id) on delete cascade,
  student_id         uuid not null,
  teacher_comment    text,
  recommendation     text,
  principal_comment  text,
  updated_at         timestamptz not null default clock_timestamp(),
  primary key (term_id, student_id),
  foreign key (school_id, student_id) references public.student (school_id, id) on delete cascade,
  constraint result_note_lengths check (
    coalesce(char_length(teacher_comment), 0) <= 400 and coalesce(char_length(recommendation), 0) <= 200
    and coalesce(char_length(principal_comment), 0) <= 400)
);

create table public.result_release (
  school_id     uuid not null references platform.schools (id) on delete cascade,
  term_id       uuid not null references public.term (id) on delete cascade,
  class_id      uuid not null,
  published_at  timestamptz not null default clock_timestamp(),
  published_by  uuid references auth.users (id),
  primary key (term_id, class_id),
  foreign key (school_id, class_id) references public.class (school_id, id) on delete cascade
);

alter table public.grading enable row level security;
alter table public.score enable row level security;
alter table public.result_note enable row level security;
alter table public.result_release enable row level security;

-- Everyone at the school may read its grading (it is shown on every result).
create policy grading_read on public.grading for select to authenticated
  using (school_id = public.my_school_id());
-- Scores: the proprietor and admins, the subject's own teacher, and the class teacher. Families read
-- only through child_result_* below (published, or CA during the term when the school allows it).
create policy score_read on public.score for select to authenticated
  using (school_id = public.my_school_id() and (
    public.is_school_admin()
    or exists (select 1 from public.teaching t where t.teacher_id = auth.uid() and t.subject_id = score.subject_id and t.class_id = score.class_id)
    or exists (select 1 from public.class c where c.id = score.class_id and c.class_teacher_id = auth.uid())));
create policy result_note_read on public.result_note for select to authenticated
  using (school_id = public.my_school_id() and (
    public.is_school_admin()
    or exists (select 1 from public.student s join public.class c on c.id = s.class_id
               where s.id = result_note.student_id and c.class_teacher_id = auth.uid())));
-- Whether a class's result is out is not private: every member of the school may know it.
create policy result_release_read on public.result_release for select to authenticated
  using (school_id = public.my_school_id());

-- ---------- Who may do what ----------

create function platform.can_score(p_me public.school_member, p_subject uuid, p_class uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select p_me.role in ('proprietor', 'school_admin')
      or exists (select 1 from public.teaching t where t.teacher_id = p_me.user_id and t.subject_id = p_subject and t.class_id = p_class)
$$;

create function platform.is_class_teacher(p_me public.school_member, p_class uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.class c where c.id = p_class and c.class_teacher_id = p_me.user_id)
$$;

create function platform.is_published(p_term uuid, p_class uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.result_release r where r.term_id = p_term and r.class_id = p_class)
$$;

create function public.grading_set(p_ca_max int, p_bands jsonb, p_show_position boolean, p_show_ca_early boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_me public.school_member := platform.require_people_manager();
begin
  if p_ca_max is null or p_ca_max not between 0 and 100 then
    raise exception 'CA must be between 0 and 100 (the exam is the rest of 100).' using errcode = 'check_violation';
  end if;
  if jsonb_typeof(p_bands) <> 'array' or jsonb_array_length(p_bands) < 2
     or not exists (select 1 from jsonb_array_elements(p_bands) b where (b ->> 'min')::numeric = 0)
     or exists (select 1 from jsonb_array_elements(p_bands) b
                where coalesce(b ->> 'grade', '') !~ '^[A-Z][A-Z0-9+-]{0,3}$' or (b ->> 'min')::numeric not between 0 and 100) then
    raise exception 'Each grade needs a short name (like A1) and a lowest score, and one grade must start at 0.' using errcode = 'check_violation';
  end if;
  insert into public.grading (school_id, ca_max, exam_max, bands, show_position, show_ca_early, updated_at)
  values (v_me.school_id, p_ca_max, 100 - p_ca_max, p_bands, coalesce(p_show_position, true), coalesce(p_show_ca_early, true), now())
  on conflict (school_id) do update set ca_max = excluded.ca_max, exam_max = excluded.exam_max, bands = excluded.bands,
    show_position = excluded.show_position, show_ca_early = excluded.show_ca_early, updated_at = now();
  perform platform.school_log(v_me.school_id, 'grading_changed', null,
    jsonb_build_object('ca', p_ca_max, 'exam', 100 - p_ca_max));
end $$;

-- A pupil's CA and exam in one subject (null leaves a box empty). Only the subject's own teacher,
-- the proprietor or an admin; after the result is published, only the proprietor or an admin, logged.
create function public.score_set(p_term uuid, p_subject uuid, p_class uuid, p_student uuid, p_ca numeric, p_exam numeric) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_me public.school_member := public.my_membership();
  v_g public.grading;
  v_published boolean;
  v_student text;
  v_subject text;
begin
  if v_me.user_id is null or not platform.can_score(v_me, p_subject, p_class) then
    raise exception 'Only the subject''s teacher, the proprietor or an admin can enter these scores.' using errcode = 'insufficient_privilege';
  end if;
  if not exists (select 1 from public.term t where t.id = p_term and t.school_id = v_me.school_id)
     or not exists (select 1 from public.student s where s.id = p_student and s.school_id = v_me.school_id and s.class_id = p_class) then
    raise exception 'That pupil isn''t in this class.' using errcode = 'no_data_found';
  end if;
  v_g := platform.grading_of(v_me.school_id);
  if p_ca is not null and (p_ca < 0 or p_ca > v_g.ca_max) then
    raise exception 'CA must be between 0 and %.', v_g.ca_max using errcode = 'check_violation';
  end if;
  if p_exam is not null and (p_exam < 0 or p_exam > v_g.exam_max) then
    raise exception 'The exam score must be between 0 and %.', v_g.exam_max using errcode = 'check_violation';
  end if;
  v_published := platform.is_published(p_term, p_class);
  if v_published and v_me.role not in ('proprietor', 'school_admin') then
    raise exception 'This result is published. Ask the proprietor or an admin to correct it.' using errcode = 'insufficient_privilege';
  end if;
  insert into public.score (school_id, term_id, class_id, subject_id, student_id, ca, exam, updated_by, updated_at)
  values (v_me.school_id, p_term, p_class, p_subject, p_student, p_ca, p_exam, v_me.user_id, clock_timestamp())
  on conflict (term_id, subject_id, student_id) do update
    set ca = excluded.ca, exam = excluded.exam, class_id = excluded.class_id, updated_by = excluded.updated_by, updated_at = excluded.updated_at;
  if v_published then
    select full_name into v_student from public.student where id = p_student;
    select name into v_subject from public.subject where id = p_subject;
    perform platform.record_log(v_me.school_id, 'score_corrected', v_student, jsonb_build_object('subject', v_subject));
  end if;
end $$;

-- The class teacher writes the comment and the recommendation; the proprietor or an admin the
-- principal's comment. Empty text clears it.
create function public.result_note_set(p_term uuid, p_student uuid, p_which text, p_text text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_me public.school_member := public.my_membership();
  v_class uuid;
  v_text text := nullif(btrim(coalesce(p_text, '')), '');
begin
  select class_id into v_class from public.student where id = p_student and school_id = v_me.school_id;
  if v_class is null or not exists (select 1 from public.term t where t.id = p_term and t.school_id = v_me.school_id) then
    raise exception 'That pupil isn''t found.' using errcode = 'no_data_found';
  end if;
  if p_which = 'principal' then
    if v_me.role not in ('proprietor', 'school_admin') then
      raise exception 'Only the proprietor or an admin writes the principal''s comment.' using errcode = 'insufficient_privilege';
    end if;
  elsif p_which in ('teacher', 'recommendation') then
    if not (v_me.role in ('proprietor', 'school_admin') or platform.is_class_teacher(v_me, v_class)) then
      raise exception 'Only the class teacher writes this.' using errcode = 'insufficient_privilege';
    end if;
  else
    raise exception 'Unknown note.' using errcode = 'check_violation';
  end if;
  if p_which = 'recommendation' and char_length(coalesce(v_text, '')) > 200
     or char_length(coalesce(v_text, '')) > 400 then
    raise exception 'That''s too long. Keep it short.' using errcode = 'check_violation';
  end if;
  insert into public.result_note (school_id, term_id, student_id) values (v_me.school_id, p_term, p_student)
  on conflict (term_id, student_id) do nothing;
  update public.result_note set
    teacher_comment = case when p_which = 'teacher' then v_text else teacher_comment end,
    recommendation = case when p_which = 'recommendation' then v_text else recommendation end,
    principal_comment = case when p_which = 'principal' then v_text else principal_comment end,
    updated_at = clock_timestamp()
  where term_id = p_term and student_id = p_student;
end $$;

-- The score sheet for one subject in one class: each pupil's name and scores, for whoever may
-- score it (the subject's teacher, the proprietor or an admin). A subject teacher who doesn't lead
-- the class sees only names here, not the pupils' records.
create function public.score_sheet(p_term uuid, p_subject uuid, p_class uuid)
returns table (student_id uuid, full_name text, ca numeric, exam numeric)
language plpgsql stable security definer set search_path = '' as $$
declare
  v_me public.school_member := public.my_membership();
begin
  if v_me.user_id is null or not platform.can_score(v_me, p_subject, p_class)
     or not exists (select 1 from public.class c where c.id = p_class and c.school_id = v_me.school_id) then
    raise exception 'Only the subject''s teacher, the proprietor or an admin can open this score sheet.' using errcode = 'insufficient_privilege';
  end if;
  return query
    select st.id, st.full_name, sc.ca, sc.exam
    from public.student st
    left join public.score sc on sc.student_id = st.id and sc.term_id = p_term and sc.subject_id = p_subject
    where st.class_id = p_class and st.status = 'active'
    order by st.full_name;
end $$;

-- ---------- One place for every calculation ----------

-- Each pupil's line in each subject: CA, exam, total, grade, remark, and place in that subject.
create function platform.result_lines(p_term uuid, p_class uuid)
returns table (student_id uuid, subject_id uuid, subject text, ca numeric, exam numeric, total numeric,
               grade text, remark text, place int, out_of int)
language sql stable security definer set search_path = '' as $$
  with g as (select platform.grading_of(k.school_id) as g from public.class k where k.id = p_class),
  s as (
    select sc.student_id, sc.subject_id, x.name, sc.ca, sc.exam, coalesce(sc.ca, 0) + coalesce(sc.exam, 0) as total
    from public.score sc
    join public.subject x on x.id = sc.subject_id
    join public.student st on st.id = sc.student_id and st.class_id = p_class and st.status = 'active'
    where sc.term_id = p_term and sc.class_id = p_class and (sc.ca is not null or sc.exam is not null))
  select s.student_id, s.subject_id, s.name, s.ca, s.exam, s.total,
         platform.band_for((g.g).bands, s.total) ->> 'grade',
         platform.band_for((g.g).bands, s.total) ->> 'remark',
         (rank() over (partition by s.subject_id order by s.total desc))::int,
         (count(*) over (partition by s.subject_id))::int
  from s cross join g
$$;

-- Days present out of school days in the term (up to today), from the gate records.
create function platform.term_attendance(p_school uuid, p_student uuid, p_from date, p_to date)
returns table (school_days int, present int)
language sql stable security definer set search_path = '' as $$
  with tz as (select timezone from platform.schools where id = p_school),
  days as (
    select d::date as day from generate_series(p_from, least(p_to, platform.school_today(p_school)), interval '1 day') d
    where platform.is_school_day(p_school, d::date)),
  seen as (
    select distinct (e.at at time zone tz.timezone)::date as day
    from public.attendance_event e, tz
    where e.student_id = p_student and e.kind = 'in'
      and not exists (select 1 from public.attendance_correction x where x.event_id = e.id))
  select count(*)::int, count(*) filter (where days.day in (select day from seen))::int from days
$$;

-- Each pupil's summary: subjects, total, average, place in class, attendance and the notes.
create function platform.result_summaries(p_term uuid, p_class uuid)
returns table (student_id uuid, full_name text, admission_no text, subjects int, total numeric, average numeric,
               place int, out_of int, school_days int, present int,
               teacher_comment text, recommendation text, principal_comment text)
language sql stable security definer set search_path = '' as $$
  with t as (select * from public.term where id = p_term),
  pupils as (select st.* from public.student st where st.class_id = p_class and st.status = 'active'),
  sums as (
    select l.student_id, count(*)::int as subjects, sum(l.total) as total, round(avg(l.total), 1) as average
    from platform.result_lines(p_term, p_class) l group by l.student_id),
  ranked as (
    select sums.*, (rank() over (order by sums.average desc))::int as place, (count(*) over ())::int as out_of from sums)
  select p.id, p.full_name, p.admission_no, coalesce(r.subjects, 0), r.total, r.average, r.place, r.out_of,
         a.school_days, a.present, n.teacher_comment, n.recommendation, n.principal_comment
  from pupils p
  cross join t
  left join ranked r on r.student_id = p.id
  left join public.result_note n on n.term_id = p_term and n.student_id = p.id
  cross join lateral platform.term_attendance(p.school_id, p.id, t.starts_on, t.ends_on) a
  order by p.full_name
$$;

-- ---------- Reading results ----------

-- Staff: the whole class (the proprietor, admins and the class teacher).
create function platform.require_class_results(p_term uuid, p_class uuid) returns public.school_member
language plpgsql stable security definer set search_path = '' as $$
declare
  v_me public.school_member := public.my_membership();
begin
  if v_me.user_id is null
     or not exists (select 1 from public.class c join public.term t on t.school_id = c.school_id
                    where c.id = p_class and t.id = p_term and c.school_id = v_me.school_id)
     or not (v_me.role in ('proprietor', 'school_admin') or platform.is_class_teacher(v_me, p_class)) then
    raise exception 'Only the class teacher, the proprietor or an admin sees the whole class''s results.' using errcode = 'insufficient_privilege';
  end if;
  return v_me;
end $$;

create function public.class_results(p_term uuid, p_class uuid)
returns table (student_id uuid, full_name text, admission_no text, subjects int, total numeric, average numeric,
               place int, out_of int, school_days int, present int,
               teacher_comment text, recommendation text, principal_comment text)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform platform.require_class_results(p_term, p_class);
  return query select * from platform.result_summaries(p_term, p_class);
end $$;

create function public.class_result_lines(p_term uuid, p_class uuid)
returns table (student_id uuid, subject_id uuid, subject text, ca numeric, exam numeric, total numeric,
               grade text, remark text, place int, out_of int)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform platform.require_class_results(p_term, p_class);
  return query select * from platform.result_lines(p_term, p_class);
end $$;

-- May I see this child's academics? Their parent, the student themselves, their class teacher, or
-- the proprietor or an admin. Returns whether I see it as family (only published, or early CA).
create function platform.child_access(p_student uuid) returns table (school_id uuid, class_id uuid, family boolean)
language plpgsql stable security definer set search_path = '' as $$
declare
  v_me public.school_member := public.my_membership();
  v_s public.student;
begin
  select * into v_s from public.student st where st.id = p_student and st.school_id = v_me.school_id;
  if v_s.id is null then raise exception 'Not found.' using errcode = 'no_data_found'; end if;
  if p_student = any (public.my_family_student_ids()) then
    return query select v_s.school_id, v_s.class_id, true;
  elsif v_me.role in ('proprietor', 'school_admin') or platform.is_class_teacher(v_me, v_s.class_id) then
    return query select v_s.school_id, v_s.class_id, false;
  else
    raise exception 'Not found.' using errcode = 'no_data_found';
  end if;
end $$;

-- The child's terms this school year: published or not, and whether any CA is in.
create function public.child_terms(p_student uuid)
returns table (term_id uuid, number int, starts_on date, ends_on date, published boolean, has_scores boolean)
language plpgsql stable security definer set search_path = '' as $$
declare
  v record;
begin
  select * into v from platform.child_access(p_student);
  return query
    select t.id, t.number::int, t.starts_on, t.ends_on,
           platform.is_published(t.id, v.class_id),
           exists (select 1 from public.score sc where sc.term_id = t.id and sc.student_id = p_student)
    from public.term t
    join public.class c on c.id = v.class_id and c.academic_year_id = t.academic_year_id
    order by t.number;
end $$;

-- One child's subjects for a term. Family: the full result once published; before that, CA only
-- when the school allows it (no exam, total, grade or place).
create function public.child_result_lines(p_student uuid, p_term uuid)
returns table (subject text, ca numeric, exam numeric, total numeric, grade text, remark text, place int, out_of int)
language plpgsql stable security definer set search_path = '' as $$
declare
  v record;
  v_g public.grading;
begin
  select * into v from platform.child_access(p_student);
  v_g := platform.grading_of(v.school_id);
  if not v.family or platform.is_published(p_term, v.class_id) then
    return query
      select l.subject, l.ca, l.exam, l.total, l.grade, l.remark,
             case when v_g.show_position then l.place end, case when v_g.show_position then l.out_of end
      from platform.result_lines(p_term, v.class_id) l where l.student_id = p_student order by l.subject;
  elsif v_g.show_ca_early then
    return query
      select x.name, sc.ca, null::numeric, null::numeric, null::text, null::text, null::int, null::int
      from public.score sc join public.subject x on x.id = sc.subject_id
      where sc.term_id = p_term and sc.student_id = p_student and sc.ca is not null order by x.name;
  end if;
end $$;

-- One child's summary for a term: only once published for family.
create function public.child_result_summary(p_student uuid, p_term uuid)
returns table (full_name text, admission_no text, class_label text, term_number int, year_name text,
               subjects int, total numeric, average numeric, place int, out_of int, school_days int, present int,
               teacher_comment text, recommendation text, principal_comment text, next_term_starts date,
               published_at timestamptz, ca_max int, exam_max int, show_position boolean)
language plpgsql stable security definer set search_path = '' as $$
declare
  v record;
  v_g public.grading;
begin
  select * into v from platform.child_access(p_student);
  if v.family and not platform.is_published(p_term, v.class_id) then return; end if;
  v_g := platform.grading_of(v.school_id);
  return query
    select r.full_name, r.admission_no, public.class_label(c.level, c.arm), t.number::int, y.name,
           r.subjects, r.total, r.average,
           case when v_g.show_position then r.place end, case when v_g.show_position then r.out_of end,
           r.school_days, r.present, r.teacher_comment, r.recommendation, r.principal_comment,
           (select n.starts_on from public.term n where n.school_id = t.school_id and n.starts_on > t.ends_on order by n.starts_on limit 1),
           (select rr.published_at from public.result_release rr where rr.term_id = p_term and rr.class_id = v.class_id),
           v_g.ca_max, v_g.exam_max, v_g.show_position
    from platform.result_summaries(p_term, v.class_id) r
    join public.term t on t.id = p_term
    join public.academic_year y on y.id = t.academic_year_id
    join public.class c on c.id = v.class_id
    where r.student_id = p_student;
end $$;

-- ---------- Publishing ----------

-- Publishes one class (or, with null, every class of the term's year). Returns the classes newly
-- published. Parents with alerts on get a push (never SMS); it's logged.
create function public.results_publish(p_term uuid, p_class uuid) returns int
language plpgsql security definer set search_path = '' as $$
declare
  v_me public.school_member := platform.require_people_manager();
  v_t public.term;
  v_school platform.schools;
  v_classes uuid[];
  v_count int;
  v_label text;
begin
  select * into v_t from public.term where id = p_term and school_id = v_me.school_id;
  if v_t.id is null then raise exception 'Term not found.' using errcode = 'no_data_found'; end if;
  select * into v_school from platform.schools where id = v_me.school_id;
  with fresh as (
    insert into public.result_release (school_id, term_id, class_id, published_by)
    select v_me.school_id, p_term, c.id, v_me.user_id
    from public.class c
    where c.school_id = v_me.school_id and c.academic_year_id = v_t.academic_year_id
      and (p_class is null or c.id = p_class)
    on conflict (term_id, class_id) do nothing
    returning class_id)
  select coalesce(array_agg(class_id), '{}') into v_classes from fresh;
  v_count := cardinality(v_classes);
  if v_count = 0 then return 0; end if;
  select string_agg(public.class_label(c.level, c.arm), ', ' order by c.level, c.arm) into v_label
  from public.class c where c.id = any (v_classes);

  -- "Samdeb: Ifeoma's First term result is ready." to families with alerts on and consent recorded.
  insert into public.message (school_id, guardian_id, student_id, kind, channel, to_phone, body, day)
  select v_me.school_id, g.id, s.id, 'result_ready', 'push', g.phone,
         v_school.short_name || ': ' || split_part(s.full_name, ' ', 1) || '''s '
           || (array['First', 'Second', 'Third'])[v_t.number] || ' term result is ready.',
         (now() at time zone v_school.timezone)::date
  from public.student s
  join public.student_guardian sg on sg.student_id = s.id
  join public.guardian g on g.id = sg.guardian_id and g.consent_on is not null
  where s.class_id = any (v_classes) and s.status = 'active'
    and exists (select 1 from public.push_device d where d.guardian_id = g.id);

  perform platform.school_log(v_me.school_id, 'results_published', null,
    jsonb_build_object('term', (array['First', 'Second', 'Third'])[v_t.number], 'classes', v_label, 'count', v_count));
  return v_count;
end $$;

-- ---------- The message queue: result alerts are push only ----------

alter table public.message drop constraint message_kind;
alter table public.message add constraint message_kind
  check (kind in ('check_in', 'check_in_late', 'check_out', 'check_out_early', 'absence', 'password_code', 'test_alert',
                  'chat_reply', 'result_ready'));

-- As before (20261128090000_chats.sql), plus: a result alert never becomes an SMS.
create or replace function public.message_result(p_id uuid, p_ok boolean, p_provider_ref text, p_error text,
                                                 p_retry_seconds int default 60)
returns void
language plpgsql security definer set search_path = '' as $$
declare
  m public.message;
begin
  select * into m from public.message where id = p_id for update;
  if m.id is null or m.status <> 'sending' then return; end if;
  if p_ok then
    update public.message set status = 'sent', sent_at = now(), provider_ref = p_provider_ref, error = null
     where id = p_id;
  elsif m.channel <> 'push' and m.attempts < 3 then
    update public.message set status = 'queued', error = p_error,
      next_attempt_at = now() + make_interval(secs => greatest(0, p_retry_seconds) * m.attempts * m.attempts)
     where id = p_id;
  else
    update public.message set status = 'failed', error = p_error where id = p_id;
    if m.channel in ('push', 'whatsapp') and m.kind not in ('test_alert', 'chat_reply', 'result_ready') then
      insert into public.message (school_id, guardian_id, student_id, event_id, kind, channel, to_phone, body, day,
                                  fallback_of)
      values (m.school_id, m.guardian_id, m.student_id, m.event_id, m.kind, 'sms', m.to_phone, m.body, m.day, m.id)
      on conflict do nothing;
    end if;
  end if;
end $$;

-- ---------- Rights (written out, as in 20261124090000_explicit_grants.sql) ----------

revoke all on public.grading, public.score, public.result_note, public.result_release from anon;
revoke insert, update, delete, truncate, references, trigger on public.grading, public.score, public.result_note, public.result_release from authenticated;
grant select on public.grading, public.score, public.result_note, public.result_release to authenticated;
grant all on public.grading, public.score, public.result_note, public.result_release to service_role;

revoke all on function platform.grading_of(uuid) from public, anon, authenticated;
revoke all on function platform.band_for(jsonb, numeric) from public, anon, authenticated;
revoke all on function platform.can_score(public.school_member, uuid, uuid) from public, anon, authenticated;
revoke all on function platform.is_class_teacher(public.school_member, uuid) from public, anon, authenticated;
revoke all on function platform.is_published(uuid, uuid) from public, anon, authenticated;
revoke all on function platform.result_lines(uuid, uuid) from public, anon, authenticated;
revoke all on function platform.term_attendance(uuid, uuid, date, date) from public, anon, authenticated;
revoke all on function platform.result_summaries(uuid, uuid) from public, anon, authenticated;
revoke all on function platform.require_class_results(uuid, uuid) from public, anon, authenticated;
revoke all on function platform.child_access(uuid) from public, anon, authenticated;

revoke all on function public.grading_set(int, jsonb, boolean, boolean) from public, anon, authenticated, service_role;
revoke all on function public.score_set(uuid, uuid, uuid, uuid, numeric, numeric) from public, anon, authenticated, service_role;
revoke all on function public.score_sheet(uuid, uuid, uuid) from public, anon, authenticated, service_role;
revoke all on function public.result_note_set(uuid, uuid, text, text) from public, anon, authenticated, service_role;
revoke all on function public.class_results(uuid, uuid) from public, anon, authenticated, service_role;
revoke all on function public.class_result_lines(uuid, uuid) from public, anon, authenticated, service_role;
revoke all on function public.child_terms(uuid) from public, anon, authenticated, service_role;
revoke all on function public.child_result_lines(uuid, uuid) from public, anon, authenticated, service_role;
revoke all on function public.child_result_summary(uuid, uuid) from public, anon, authenticated, service_role;
revoke all on function public.results_publish(uuid, uuid) from public, anon, authenticated, service_role;

grant execute on function public.grading_set(int, jsonb, boolean, boolean) to authenticated, service_role;
grant execute on function public.score_set(uuid, uuid, uuid, uuid, numeric, numeric) to authenticated, service_role;
grant execute on function public.score_sheet(uuid, uuid, uuid) to authenticated, service_role;
grant execute on function public.result_note_set(uuid, uuid, text, text) to authenticated, service_role;
grant execute on function public.class_results(uuid, uuid) to authenticated, service_role;
grant execute on function public.class_result_lines(uuid, uuid) to authenticated, service_role;
grant execute on function public.child_terms(uuid) to authenticated, service_role;
grant execute on function public.child_result_lines(uuid, uuid) to authenticated, service_role;
grant execute on function public.child_result_summary(uuid, uuid) to authenticated, service_role;
grant execute on function public.results_publish(uuid, uuid) to authenticated, service_role;
