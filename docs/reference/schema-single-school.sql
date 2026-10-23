-- REFERENCE ONLY: Stage 3 design for ONE school per database (PRD v1.1).
-- Wardwise (PRD v1.2) is multi-school: adapt in Stage 1 so every table has school_id
-- and every row-level security policy also checks the user's school.

-- =====================================================================
-- School System: database design for ONE school's installation
-- PRD v1.1. The same file is applied to Echelon's database and to
-- Samdeb's database. The two databases never connect to each other.
-- Target: PostgreSQL 15+ on Supabase (auth.users is Supabase's login table).
-- Stage 3 = design. Applied and tested on a live database in Stage 4.
-- =====================================================================

create extension if not exists pgcrypto;

-- ---------- Fixed lists ----------
create type user_role        as enum ('super_admin','school_admin','teacher','gate_officer','parent','student');
create type account_status   as enum ('active','disabled');
create type class_level      as enum ('JSS1','JSS2','JSS3','SS1','SS2','SS3');
create type student_status   as enum ('active','graduated','withdrawn','transferred');
create type token_status     as enum ('active','disabled');
create type event_type       as enum ('in','out');
create type scan_method      as enum ('camera','scanner','manual');
create type msg_channel      as enum ('whatsapp','sms','in_app');
create type msg_status       as enum ('queued','sent','delivered','failed');

-- ---------- The school (exactly one row per installation) ----------
create table school (
  id                       uuid primary key default gen_random_uuid(),
  one_row                  boolean not null default true unique check (one_row),   -- a second school row is impossible
  name                     text not null,
  short_name               text not null,
  logo_path                text,
  brand_color              text not null,
  tint_color               text not null,
  address                  text,
  timezone                 text not null default 'Africa/Lagos',
  start_time               time not null,
  late_after               time not null,
  close_time               time not null,
  duplicate_window_seconds int  not null default 30 check (duplicate_window_seconds between 5 and 300),
  absence_alert_time       time not null default '09:00',
  absence_auto_send        boolean not null default false,
  monthly_message_budget   int  check (monthly_message_budget >= 0),
  created_at               timestamptz not null default now()
);

-- Every other table carries school_id with a foreign key to school(id).
-- Because school has exactly one row, every record is forced to belong to THIS school.

-- ---------- People and access ----------
create table app_user (
  id                    uuid primary key references auth.users(id),
  school_id             uuid not null references school(id),
  full_name             text not null,
  phone                 text,
  email                 text,
  role                  user_role not null,
  is_system_owner       boolean not null default false,   -- your support account; every sign-in is audited
  status                account_status not null default 'active',
  must_change_password  boolean not null default true,
  guardian_id           uuid,          -- set for parent accounts
  student_id            uuid,          -- set for student accounts
  created_at            timestamptz not null default now(),
  check (phone is not null or email is not null)
);

create table academic_year (
  id         uuid primary key default gen_random_uuid(),
  school_id  uuid not null references school(id),
  name       text not null,                    -- e.g. 2026/2027
  starts_on  date not null,
  ends_on    date not null,
  check (ends_on > starts_on)
);

create table term (
  id                uuid primary key default gen_random_uuid(),
  school_id         uuid not null references school(id),
  academic_year_id  uuid not null references academic_year(id),
  name              text not null,             -- First, Second, Third
  starts_on         date not null,
  ends_on           date not null
);

create table non_school_day (                  -- holidays: no absence alerts (FR-15.2)
  id         uuid primary key default gen_random_uuid(),
  school_id  uuid not null references school(id),
  day        date not null,
  reason     text not null,
  unique (school_id, day)
);

create table class (
  id                uuid primary key default gen_random_uuid(),
  school_id         uuid not null references school(id),
  academic_year_id  uuid not null references academic_year(id),
  level             class_level not null,
  arm               text not null,             -- A, B, Gold ...
  class_teacher_id  uuid references app_user(id),
  unique (academic_year_id, level, arm)
);

-- ---------- Students and guardians (FR-3.x) ----------
create table student (
  id              uuid primary key default gen_random_uuid(),
  school_id       uuid not null references school(id),
  admission_no    text not null unique,
  full_name       text not null,
  photo_path      text,                        -- private storage, signed expiring links only
  date_of_birth   date,
  gender          text check (gender in ('female','male')),
  class_id        uuid references class(id),
  status          student_status not null default 'active',
  admission_date  date,
  archived_at     timestamptz,                 -- archive instead of delete (FR-3.8)
  created_at      timestamptz not null default now()
);

create table guardian (
  id                 uuid primary key default gen_random_uuid(),
  school_id          uuid not null references school(id),
  full_name          text not null,
  phone              text not null,            -- required (FR-3.2)
  email              text,
  address            text,
  consent_given_at   timestamptz,              -- data and messaging consent (NDPA)
  consent_method     text,
  created_at         timestamptz not null default now()
);

create table student_guardian (                -- siblings and multiple guardians (FR-3.3)
  school_id      uuid not null references school(id),
  student_id     uuid not null references student(id),
  guardian_id    uuid not null references guardian(id),
  relationship   text not null,
  is_primary     boolean not null default false,
  can_pick_up    boolean not null default false,
  primary key (student_id, guardian_id)
);

alter table app_user add foreign key (guardian_id) references guardian(id);
alter table app_user add foreign key (student_id)  references student(id);

-- ---------- ID cards (FR-4.x) ----------
create table card_token (
  id               uuid primary key default gen_random_uuid(),
  school_id        uuid not null references school(id),
  student_id       uuid not null references student(id),
  token            text not null unique
                   default upper(substr(translate(encode(gen_random_bytes(18),'base64'),'+/=0O1lI','XYZABCDE'),1,20)),
                   -- 20 random characters; never derived from the admission number (FR-4.2)
  status           token_status not null default 'active',
  issued_at        timestamptz not null default now(),
  issued_by        uuid references app_user(id),
  disabled_at      timestamptz,
  disabled_reason  text,
  check ((status = 'disabled') = (disabled_at is not null))
);
create unique index one_active_card_per_student on card_token(student_id) where status = 'active';

-- ---------- Gate (FR-5.x) ----------
create table attendance_event (               -- append-only: corrections are new rows (FR-5.13)
  id               uuid primary key default gen_random_uuid(),
  school_id        uuid not null references school(id),
  student_id       uuid not null references student(id),
  type             event_type not null,
  occurred_at      timestamptz not null default now(),
  officer_id       uuid not null references app_user(id),
  method           scan_method not null,
  gate_name        text not null,
  card_token_id    uuid references card_token(id),
  is_manual        boolean not null default false,
  manual_reason    text,
  is_late          boolean not null default false,
  picked_up_by     text,
  corrects_event   uuid references attendance_event(id),   -- an admin correction points at the event it replaces
  check (is_manual = (method = 'manual')),
  check (not is_manual or manual_reason is not null)       -- manual always needs a reason (section 8)
);
create index attendance_by_student_day on attendance_event(student_id, occurred_at);

create table early_dismissal (                 -- FR-5.11
  id           uuid primary key default gen_random_uuid(),
  school_id    uuid not null references school(id),
  student_id   uuid not null references student(id),
  day          date not null,
  reason       text not null,
  cleared_by   uuid not null references app_user(id),
  cleared_at   timestamptz not null default now()
);

create table excused_absence (                 -- FR-7.5
  id             uuid primary key default gen_random_uuid(),
  school_id      uuid not null references school(id),
  student_id     uuid not null references student(id),
  day            date not null,
  reason         text not null,
  document_path  text,
  recorded_by    uuid not null references app_user(id),
  unique (student_id, day)
);

-- Daily attendance is CALCULATED from the raw events, never typed in,
-- so the daily report always matches the scans (PRD 18 acceptance).
create view daily_attendance with (security_invoker = true) as
select s.school_id,
       s.id as student_id,
       d.day,
       min(e.occurred_at) filter (where e.type = 'in')  as first_in,
       max(e.occurred_at) filter (where e.type = 'out') as last_out,
       case
         when count(e.*) filter (where e.type = 'in') = 0 and x.id is not null then 'excused'
         when count(e.*) filter (where e.type = 'in') = 0 then 'absent'
         when bool_or(e.is_late) then 'late'
         else 'present'
       end as status
from student s
cross join (select (now() at time zone 'Africa/Lagos')::date as day) d
left join attendance_event e
       on e.student_id = s.id
      and not exists (select 1 from attendance_event c where c.corrects_event = e.id)
      and (e.occurred_at at time zone 'Africa/Lagos')::date = d.day
left join excused_absence x on x.student_id = s.id and x.day = d.day
where s.status = 'active'
group by s.school_id, s.id, d.day, x.id;

-- ---------- Parent messages (FR-6.x) ----------
create table message_template (
  id         uuid primary key default gen_random_uuid(),
  school_id  uuid not null references school(id),
  key        text not null,                    -- check_in, check_in_late, check_out, absence
  channel    msg_channel not null,
  body       text not null,                    -- placeholders: {school} {first_name} {time} {start_time}
  unique (key, channel)
);

create table message (                         -- the queue: the scan never waits for sending
  id               uuid primary key default gen_random_uuid(),
  school_id        uuid not null references school(id),
  guardian_id      uuid not null references guardian(id),
  student_id       uuid references student(id),
  event_id         uuid references attendance_event(id),
  channel          msg_channel not null,
  template_key     text not null,
  body             text not null,
  status           msg_status not null default 'queued',
  attempts         int not null default 0,
  next_attempt_at  timestamptz not null default now(),
  fallback_of      uuid references message(id),  -- the SMS sent because WhatsApp failed
  provider_ref     text,
  error            text,
  created_at       timestamptz not null default now(),
  sent_at          timestamptz,
  delivered_at     timestamptz
);
create index message_queue on message(status, next_attempt_at) where status in ('queued','failed');

-- ---------- Audit log (FR-16.x) ----------
create table audit_log (                       -- add-only. Nobody at the school can edit or delete.
  id          bigint generated always as identity primary key,
  school_id   uuid not null references school(id),
  at          timestamptz not null default now(),
  actor_id    uuid references app_user(id),
  action      text not null,                   -- e.g. manual_check_in, card_reissued, settings_changed, record_viewed
  entity      text not null,
  entity_id   uuid,
  details     jsonb not null default '{}'
);

create function block_change() returns trigger language plpgsql as $$
begin
  raise exception '% rows cannot be %', tg_table_name, lower(tg_op);
end $$;

create trigger audit_log_no_update  before update or delete on audit_log        for each row execute function block_change();
create trigger events_no_change     before update or delete on attendance_event for each row execute function block_change();
create trigger student_no_delete    before delete on student                    for each row execute function block_change();
create trigger guardian_no_delete   before delete on guardian                   for each row execute function block_change();
create trigger school_no_delete     before delete on school                     for each row execute function block_change();

-- ---------- Who is asking? (used by the access rules) ----------
create function me() returns app_user language sql stable security definer set search_path = public as $$
  select * from app_user where id = auth.uid() and status = 'active'
$$;
create function my_role() returns user_role language sql stable as $$ select (me()).role $$;
create function is_admin() returns boolean language sql stable as $$ select my_role() in ('super_admin','school_admin') $$;
create function my_class_ids() returns setof uuid language sql stable security definer set search_path = public as $$
  select id from class where class_teacher_id = auth.uid()
$$;
create function my_children() returns setof uuid language sql stable security definer set search_path = public as $$
  select sg.student_id from student_guardian sg where sg.guardian_id = (me()).guardian_id
$$;

-- ---------- Access rules: switched on for EVERY table ----------
alter table school            enable row level security;
alter table app_user          enable row level security;
alter table academic_year     enable row level security;
alter table term              enable row level security;
alter table non_school_day    enable row level security;
alter table class             enable row level security;
alter table student           enable row level security;
alter table guardian          enable row level security;
alter table student_guardian  enable row level security;
alter table card_token        enable row level security;
alter table attendance_event  enable row level security;
alter table early_dismissal   enable row level security;
alter table excused_absence   enable row level security;
alter table message_template  enable row level security;
alter table message           enable row level security;
alter table audit_log         enable row level security;

-- school settings: everyone signed in may read (name, colours, times); only admins change them
create policy school_read   on school for select using (me() is not null);
create policy school_admin  on school for update using (is_admin());

-- accounts: you see your own; admins see and manage all
create policy user_self     on app_user for select using (id = auth.uid() or is_admin());
create policy user_admin    on app_user for all    using (is_admin()) with check (is_admin());

create policy year_read     on academic_year  for select using (me() is not null);
create policy year_admin    on academic_year  for all    using (is_admin()) with check (is_admin());
create policy term_read     on term           for select using (me() is not null);
create policy term_admin    on term           for all    using (is_admin()) with check (is_admin());
create policy nsd_read      on non_school_day for select using (me() is not null);
create policy nsd_admin     on non_school_day for all    using (is_admin()) with check (is_admin());
create policy class_read    on class          for select using (is_admin() or my_role() = 'teacher');
create policy class_admin   on class          for all    using (is_admin()) with check (is_admin());

-- students: admins all; teacher own class; parent own children; student self.
-- Gate officers have NO direct access: they use gate_search() and record_scan() below (FR-2.2 "search only").
create policy student_admin   on student for all    using (is_admin()) with check (is_admin());
create policy student_teacher on student for select using (my_role() = 'teacher' and class_id in (select my_class_ids()));
create policy student_parent  on student for select using (my_role() = 'parent'  and id in (select my_children()));
create policy student_self    on student for select using (my_role() = 'student' and id = (me()).student_id);

create policy guardian_admin  on guardian for all    using (is_admin()) with check (is_admin());
create policy guardian_self   on guardian for select using (my_role() = 'parent' and id = (me()).guardian_id);
create policy sg_admin        on student_guardian for all    using (is_admin()) with check (is_admin());
create policy sg_parent       on student_guardian for select using (my_role() = 'parent' and guardian_id = (me()).guardian_id);

-- card tokens: admins only. Parents, students and teachers never see a token.
create policy card_admin      on card_token for all using (is_admin()) with check (is_admin());

-- attendance: read by role; nobody inserts directly (only record_scan / record_manual)
create policy att_admin       on attendance_event for select using (is_admin());
create policy att_teacher     on attendance_event for select using (my_role() = 'teacher' and student_id in (select id from student where class_id in (select my_class_ids())));
create policy att_parent      on attendance_event for select using (my_role() = 'parent'  and student_id in (select my_children()));
create policy att_self        on attendance_event for select using (my_role() = 'student' and student_id = (me()).student_id);

create policy early_admin     on early_dismissal  for all    using (is_admin()) with check (is_admin());
create policy excused_admin   on excused_absence  for all    using (is_admin()) with check (is_admin());
create policy excused_parent  on excused_absence  for select using (my_role() = 'parent' and student_id in (select my_children()));
create policy tmpl_admin      on message_template for all    using (is_admin()) with check (is_admin());
create policy msg_admin       on message          for select using (is_admin());
create policy msg_parent      on message          for select using (my_role() = 'parent' and guardian_id = (me()).guardian_id);
create policy audit_admin     on audit_log        for select using (is_admin());
-- No insert/update/delete policies on message or audit_log: only the system's own functions write them.

-- ---------- Gate functions (rules live in the database, not only in the screen) ----------
-- gate_search: what a gate officer may see when searching (name, class, photo, status today). Nothing else.
create function gate_search(q text)
returns table (student_id uuid, full_name text, class_label text, photo_path text, status student_status)
language sql stable security definer set search_path = public as $$
  select s.id, s.full_name, c.level || ' ' || c.arm, s.photo_path, s.status
  from student s left join class c on c.id = s.class_id
  where my_role() in ('gate_officer','school_admin','super_admin')
    and s.archived_at is null
    and (s.full_name ilike '%' || q || '%' or s.admission_no ilike '%' || q || '%')
  order by s.full_name
  limit 10
$$;

-- record_scan: the whole PRD 6.5 + section 8 decision, in one place, in one transaction.
-- Returns what the gate screen shows. Messages are queued, so the scan never waits for WhatsApp.
create function record_scan(p_token text, p_method scan_method, p_gate text, p_confirm_reentry boolean default false)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_me       app_user := me();
  v_school   school;
  v_card     card_token;
  v_student  student;
  v_last     attendance_event;
  v_type     event_type;
  v_late     boolean := false;
  v_now      timestamptz := now();
  v_today    date := (now() at time zone 'Africa/Lagos')::date;
  v_event    uuid;
begin
  if v_me.role not in ('gate_officer','school_admin','super_admin') then
    return jsonb_build_object('state','not_allowed');
  end if;
  select * into v_school from school;
  select * into v_card from card_token where token = upper(trim(p_token));
  if not found then return jsonb_build_object('state','card_not_recognised'); end if;    -- includes any other school's card
  select * into v_student from student where id = v_card.student_id;
  if v_card.status = 'disabled' then
    return jsonb_build_object('state','card_disabled','student',v_student.full_name,'disabled_at',v_card.disabled_at);
  end if;
  if v_student.status <> 'active' then
    return jsonb_build_object('state','student_not_active','student',v_student.full_name,'status',v_student.status);
  end if;
  -- one scan at a time per student, so two lanes cannot record the same student twice
  perform pg_advisory_xact_lock(hashtext(v_student.id::text));
  select * into v_last from attendance_event
   where student_id = v_student.id
     and not exists (select 1 from attendance_event c where c.corrects_event = attendance_event.id)
     and (occurred_at at time zone 'Africa/Lagos')::date = v_today
   order by occurred_at desc limit 1;
  if v_last.id is not null and v_last.card_token_id = v_card.id
     and v_now - v_last.occurred_at < make_interval(secs => v_school.duplicate_window_seconds) then
    return jsonb_build_object('state','duplicate','student',v_student.full_name,'last_type',v_last.type,'last_at',v_last.occurred_at);
  end if;
  if v_last.id is not null and v_last.type = 'out' and not p_confirm_reentry then
    return jsonb_build_object('state','confirm_reentry','student',v_student.full_name,'left_at',v_last.occurred_at);
  end if;
  v_type := case when v_last.id is not null and v_last.type = 'in' then 'out' else 'in' end;
  v_late := v_type = 'in' and v_last.id is null
            and (v_now at time zone 'Africa/Lagos')::time > v_school.late_after;
  insert into attendance_event(school_id, student_id, type, occurred_at, officer_id, method, gate_name, card_token_id, is_late)
  values (v_school.id, v_student.id, v_type, v_now, v_me.id, p_method, p_gate, v_card.id, v_late)
  returning id into v_event;
  perform queue_parent_messages(v_event);
  if p_confirm_reentry then
    insert into audit_log(school_id, actor_id, action, entity, entity_id) values (v_school.id, v_me.id, 'reentry_confirmed', 'attendance_event', v_event);
  end if;
  return jsonb_build_object('state', case v_type when 'in' then 'checked_in' else 'checked_out' end,
                            'event_id', v_event, 'student', v_student.full_name, 'late', v_late, 'at', v_now);
end $$;

-- queue_parent_messages: one WhatsApp message per linked guardian, written to the queue.
-- A background worker sends them, retries, and falls back to SMS (FR-6.4). Defined in Stage 8.
create function queue_parent_messages(p_event uuid) returns void language plpgsql security definer set search_path = public as $$
begin
  -- Stage 8: fill templates and insert into message(...) with status 'queued'
  return;
end $$;

-- record_manual (FR-5.7) and reissue_card (FR-4.4) follow the same pattern and are built in Stages 6 and 7.

revoke all on function record_scan(text, scan_method, text, boolean) from public;
grant execute on function record_scan(text, scan_method, text, boolean) to authenticated;
revoke all on function gate_search(text) from public;
grant execute on function gate_search(text) to authenticated;

-- ---------- Later phases (designed in their own stages, same rules apply) ----------
-- Phase 3: subject, assessment_component, score, grade_scale, report_card, timetable_slot,
--          conversation, conversation_message, teacher_note (shared|internal), commendation_incident,
--          homework, meeting_slot, meeting_booking, welfare_record (restricted, every view audited)
-- Phase 4: fee_item, invoice, invoice_line, payment, receipt
-- Phase 2: announcement, announcement_read
