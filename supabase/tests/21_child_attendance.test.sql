-- Step 11: a child's attendance this term. Their parent sees it; another parent, a teacher who
-- doesn't lead the class and another school don't. School days only; a corrected entry doesn't
-- count; late and excused days show as such.
begin;

create extension if not exists pgtap with schema extensions;

select plan(11);

insert into platform.schools (id, name, short_name, subdomain, brand_color, tint_color) values
  ('00000000-0000-0000-0000-0000000000aa', 'Days School A', 'Days A', 'days-a', '#065F46', '#ECFDF5'),
  ('00000000-0000-0000-0000-0000000000bb', 'Days School B', 'Days B', 'days-b', '#0A3D8F', '#EAF1FC');
insert into auth.users (id, email, aud, role, created_at) values
  ('00000000-0000-0000-0000-00000000000a', 'admin-a@days.test', 'authenticated', 'authenticated', now()),
  ('00000000-0000-0000-0000-00000000000c', 'teacher-a@days.test', 'authenticated', 'authenticated', now()),
  ('00000000-0000-0000-0000-00000000000e', 'parent1-a@days.test', 'authenticated', 'authenticated', now()),
  ('00000000-0000-0000-0000-00000000000f', 'parent2-a@days.test', 'authenticated', 'authenticated', now()),
  ('00000000-0000-0000-0000-0000000000b1', 'admin-b@days.test', 'authenticated', 'authenticated', now());
insert into public.guardian (id, school_id, full_name, phone) values
  ('00000000-0000-0000-0000-0000000e0031', '00000000-0000-0000-0000-0000000000aa', 'Funke Bello', '+2348000000401'),
  ('00000000-0000-0000-0000-0000000e0032', '00000000-0000-0000-0000-0000000000aa', 'Nkem Okoro', '+2348000000402');
insert into public.academic_year (id, school_id, name, starts_on, ends_on, is_current) values
  ('00000000-0000-0000-0000-00000000a001', '00000000-0000-0000-0000-0000000000aa', '2026/2027', current_date - 60, current_date + 200, true);
insert into public.term (id, school_id, academic_year_id, number, starts_on, ends_on) values
  ('00000000-0000-0000-0000-00000000a011', '00000000-0000-0000-0000-0000000000aa', '00000000-0000-0000-0000-00000000a001', 1, current_date - 21, current_date + 60);
insert into public.class (id, school_id, academic_year_id, level, arm) values
  ('00000000-0000-0000-0000-00000000a021', '00000000-0000-0000-0000-0000000000aa', '00000000-0000-0000-0000-00000000a001', 'jss1', 'A');
insert into public.student (id, school_id, admission_no, full_name, class_id) values
  ('00000000-0000-0000-0000-0000000e0021', '00000000-0000-0000-0000-0000000000aa', 'DA/001', 'Tolu Bello', '00000000-0000-0000-0000-00000000a021'),
  ('00000000-0000-0000-0000-0000000e0022', '00000000-0000-0000-0000-0000000000aa', 'DA/002', 'Femi Okoro', '00000000-0000-0000-0000-00000000a021');
insert into public.student_guardian (school_id, student_id, guardian_id, relationship, is_primary) values
  ('00000000-0000-0000-0000-0000000000aa', '00000000-0000-0000-0000-0000000e0021', '00000000-0000-0000-0000-0000000e0031', 'mother', true),
  ('00000000-0000-0000-0000-0000000000aa', '00000000-0000-0000-0000-0000000e0022', '00000000-0000-0000-0000-0000000e0032', 'mother', true);
insert into public.school_member (school_id, user_id, full_name, email, role, guardian_id, must_change_password) values
  ('00000000-0000-0000-0000-0000000000aa', '00000000-0000-0000-0000-00000000000a', 'Ada Admin', 'admin-a@days.test', 'school_admin', null, false),
  ('00000000-0000-0000-0000-0000000000aa', '00000000-0000-0000-0000-00000000000c', 'Tobi Teacher', 'teacher-a@days.test', 'teacher', null, false),
  ('00000000-0000-0000-0000-0000000000aa', '00000000-0000-0000-0000-00000000000e', 'Funke Bello', 'parent1-a@days.test', 'parent', '00000000-0000-0000-0000-0000000e0031', false),
  ('00000000-0000-0000-0000-0000000000aa', '00000000-0000-0000-0000-00000000000f', 'Nkem Okoro', 'parent2-a@days.test', 'parent', '00000000-0000-0000-0000-0000000e0032', false),
  ('00000000-0000-0000-0000-0000000000bb', '00000000-0000-0000-0000-0000000000b1', 'Bayo Admin', 'admin-b@days.test', 'school_admin', null, false);

create function pg_temp.act_as(p_user uuid) returns void language plpgsql as $$
begin
  execute 'reset role';
  perform set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated', 'aal', 'aal2')::text, true);
  execute 'set local role authenticated';
end $$;
grant execute on function pg_temp.act_as(uuid) to authenticated;
-- The n-th weekday back, starting two days ago (clear of any time-zone edge at midnight).
create function pg_temp.wd(n int) returns date language sql as $$
  select d::date from generate_series(current_date - 2, current_date - 30, interval '-1 day') d
  where extract(isodow from d) < 6 order by d desc offset n - 1 limit 1
$$;
grant execute on function pg_temp.wd(int) to authenticated;

-- Tolu: in on time on day 1; late on day 2; on day 3 an entry that was corrected (so absent);
-- excused on day 4.
insert into public.attendance_event (id, school_id, student_id, kind, at, method, gate, manual_reason, is_late) values
  ('00000000-0000-0000-0000-00000000e001', '00000000-0000-0000-0000-0000000000aa', '00000000-0000-0000-0000-0000000e0021', 'in', pg_temp.wd(1) + time '07:30' - interval '1 hour', 'manual', 'Main gate', 'forgot_card', false),
  ('00000000-0000-0000-0000-00000000e002', '00000000-0000-0000-0000-0000000000aa', '00000000-0000-0000-0000-0000000e0021', 'out', pg_temp.wd(1) + time '16:05' - interval '1 hour', 'manual', 'Main gate', 'forgot_card', false),
  ('00000000-0000-0000-0000-00000000e003', '00000000-0000-0000-0000-0000000000aa', '00000000-0000-0000-0000-0000000e0021', 'in', pg_temp.wd(2) + time '08:10' - interval '1 hour', 'manual', 'Main gate', 'forgot_card', true),
  ('00000000-0000-0000-0000-00000000e004', '00000000-0000-0000-0000-0000000000aa', '00000000-0000-0000-0000-0000000e0021', 'in', pg_temp.wd(3) + time '07:30' - interval '1 hour', 'manual', 'Main gate', 'forgot_card', false),
  -- The school's first ever gate scan (another child), five school days back.
  ('00000000-0000-0000-0000-00000000e005', '00000000-0000-0000-0000-0000000000aa', '00000000-0000-0000-0000-0000000e0022', 'in', pg_temp.wd(5) + time '07:30' - interval '1 hour', 'manual', 'Main gate', 'forgot_card', false);
insert into public.attendance_correction (school_id, event_id, reason) values
  ('00000000-0000-0000-0000-0000000000aa', '00000000-0000-0000-0000-00000000e004', 'Wrong student');
insert into public.excused_absence (school_id, student_id, day, reason) values
  ('00000000-0000-0000-0000-0000000000aa', '00000000-0000-0000-0000-0000000e0021', pg_temp.wd(4), 'Hospital visit');

select pg_temp.act_as('00000000-0000-0000-0000-00000000000e');
select is((select status from public.child_attendance('00000000-0000-0000-0000-0000000e0021') where day = pg_temp.wd(1)), 'present', 'Her parent sees an on-time day as present');
select is((select status from public.child_attendance('00000000-0000-0000-0000-0000000e0021') where day = pg_temp.wd(2)), 'late', 'a late day as late');
select is((select status from public.child_attendance('00000000-0000-0000-0000-0000000e0021') where day = pg_temp.wd(3)), 'absent', 'a corrected entry doesn''t count');
select is((select excused_reason from public.child_attendance('00000000-0000-0000-0000-0000000e0021') where day = pg_temp.wd(4)), 'Hospital visit', 'an excused day with its reason');
select is((select count(*) from public.child_attendance('00000000-0000-0000-0000-0000000e0021') where extract(isodow from day) >= 6), 0::bigint, 'Weekends never count');
select is((select max(day) from public.child_attendance('00000000-0000-0000-0000-0000000e0021')) <= current_date + 1, true, 'and nothing after today');
select is((select min(day) from public.child_attendance('00000000-0000-0000-0000-0000000e0021')), pg_temp.wd(5),
  'Days before the school''s first gate scan don''t count as absences');
select throws_ok($$select * from public.child_attendance('00000000-0000-0000-0000-0000000e0022')$$, 'P0002', null, 'but never another family''s child');

select pg_temp.act_as('00000000-0000-0000-0000-00000000000c');
select throws_ok($$select * from public.child_attendance('00000000-0000-0000-0000-0000000e0021')$$, 'P0002', null, 'A teacher who doesn''t lead the class sees nothing');

select pg_temp.act_as('00000000-0000-0000-0000-0000000000b1');
select throws_ok($$select * from public.child_attendance('00000000-0000-0000-0000-0000000e0021')$$, 'P0002', null, 'Another school sees nothing');

select pg_temp.act_as('00000000-0000-0000-0000-00000000000a');
select is((select count(*) from public.child_attendance('00000000-0000-0000-0000-0000000e0021') where status = 'late'), 1::bigint, 'The office sees the same days');

select * from finish();
rollback;
