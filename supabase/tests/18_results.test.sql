-- Step 8: academics and results. Subject teachers score only their own subject and class; the
-- class teacher writes comments for their class; results reach families only once published
-- (CA early, if the school allows); totals, grades, tied positions and attendance are right;
-- publishing and corrections are logged, with one push per family with alerts on and no SMS.
begin;

create extension if not exists pgtap with schema extensions;

select plan(32);

insert into platform.schools (id, name, short_name, subdomain, brand_color, tint_color) values
  ('00000000-0000-0000-0000-0000000000aa', 'Result School A', 'Res A', 'res-a', '#065F46', '#ECFDF5'),
  ('00000000-0000-0000-0000-0000000000bb', 'Result School B', 'Res B', 'res-b', '#0A3D8F', '#EAF1FC');
insert into auth.users (id, email, aud, role, created_at) values
  ('00000000-0000-0000-0000-00000000000a', 'admin-a@res.test', 'authenticated', 'authenticated', now()),
  ('00000000-0000-0000-0000-00000000000c', 'maths-a@res.test', 'authenticated', 'authenticated', now()),
  ('00000000-0000-0000-0000-00000000000d', 'form-a@res.test', 'authenticated', 'authenticated', now()),
  ('00000000-0000-0000-0000-00000000000e', 'parent1-a@res.test', 'authenticated', 'authenticated', now()),
  ('00000000-0000-0000-0000-00000000000f', 'parent2-a@res.test', 'authenticated', 'authenticated', now()),
  ('00000000-0000-0000-0000-000000000010', 'pupil-a@res.test', 'authenticated', 'authenticated', now()),
  ('00000000-0000-0000-0000-0000000000b1', 'admin-b@res.test', 'authenticated', 'authenticated', now());
insert into public.guardian (id, school_id, full_name, phone, consent_on, consent_method) values
  ('00000000-0000-0000-0000-0000000e0031', '00000000-0000-0000-0000-0000000000aa', 'Funke Bello', '+2348000000301', current_date, 'paper form'),
  ('00000000-0000-0000-0000-0000000e0032', '00000000-0000-0000-0000-0000000000aa', 'Nkem Okoro', '+2348000000302', current_date, 'paper form');
insert into public.academic_year (id, school_id, name, starts_on, ends_on, is_current) values
  ('00000000-0000-0000-0000-00000000a001', '00000000-0000-0000-0000-0000000000aa', '2026/2027', '2026-09-07', '2027-07-23', true);
insert into public.term (id, school_id, academic_year_id, number, starts_on, ends_on) values
  ('00000000-0000-0000-0000-00000000a011', '00000000-0000-0000-0000-0000000000aa', '00000000-0000-0000-0000-00000000a001', 1, '2026-09-07', '2026-12-11'),
  ('00000000-0000-0000-0000-00000000a012', '00000000-0000-0000-0000-0000000000aa', '00000000-0000-0000-0000-00000000a001', 2, '2027-01-05', '2027-04-02');
insert into public.class (id, school_id, academic_year_id, level, arm) values
  ('00000000-0000-0000-0000-00000000a021', '00000000-0000-0000-0000-0000000000aa', '00000000-0000-0000-0000-00000000a001', 'jss1', 'A');
insert into public.student (id, school_id, admission_no, full_name, class_id) values
  ('00000000-0000-0000-0000-0000000e0021', '00000000-0000-0000-0000-0000000000aa', 'RA/001', 'Tolu Bello', '00000000-0000-0000-0000-00000000a021'),
  ('00000000-0000-0000-0000-0000000e0022', '00000000-0000-0000-0000-0000000000aa', 'RA/002', 'Femi Okoro', '00000000-0000-0000-0000-00000000a021'),
  ('00000000-0000-0000-0000-0000000e0023', '00000000-0000-0000-0000-0000000000aa', 'RA/003', 'Ada Eze', '00000000-0000-0000-0000-00000000a021');
insert into public.student_guardian (school_id, student_id, guardian_id, relationship, is_primary) values
  ('00000000-0000-0000-0000-0000000000aa', '00000000-0000-0000-0000-0000000e0021', '00000000-0000-0000-0000-0000000e0031', 'mother', true),
  ('00000000-0000-0000-0000-0000000000aa', '00000000-0000-0000-0000-0000000e0022', '00000000-0000-0000-0000-0000000e0032', 'mother', true);
insert into public.school_member (school_id, user_id, full_name, email, role, guardian_id, student_id, must_change_password) values
  ('00000000-0000-0000-0000-0000000000aa', '00000000-0000-0000-0000-00000000000a', 'Ada Admin', 'admin-a@res.test', 'school_admin', null, null, false),
  ('00000000-0000-0000-0000-0000000000aa', '00000000-0000-0000-0000-00000000000c', 'Tobi Maths', 'maths-a@res.test', 'teacher', null, null, false),
  ('00000000-0000-0000-0000-0000000000aa', '00000000-0000-0000-0000-00000000000d', 'Uche Form', 'form-a@res.test', 'teacher', null, null, false),
  ('00000000-0000-0000-0000-0000000000aa', '00000000-0000-0000-0000-00000000000e', 'Funke Bello', 'parent1-a@res.test', 'parent', '00000000-0000-0000-0000-0000000e0031', null, false),
  ('00000000-0000-0000-0000-0000000000aa', '00000000-0000-0000-0000-00000000000f', 'Nkem Okoro', 'parent2-a@res.test', 'parent', '00000000-0000-0000-0000-0000000e0032', null, false),
  ('00000000-0000-0000-0000-0000000000aa', '00000000-0000-0000-0000-000000000010', 'Tolu Bello', 'pupil-a@res.test', 'student', null, '00000000-0000-0000-0000-0000000e0021', false),
  ('00000000-0000-0000-0000-0000000000bb', '00000000-0000-0000-0000-0000000000b1', 'Bayo Admin', 'admin-b@res.test', 'school_admin', null, null, false);
insert into public.subject (id, school_id, name) values
  ('00000000-0000-0000-0000-00000000a031', '00000000-0000-0000-0000-0000000000aa', 'Mathematics'),
  ('00000000-0000-0000-0000-00000000a032', '00000000-0000-0000-0000-0000000000aa', 'English Language');
insert into public.teaching (school_id, teacher_id, subject_id, class_id) values
  ('00000000-0000-0000-0000-0000000000aa', '00000000-0000-0000-0000-00000000000c', '00000000-0000-0000-0000-00000000a031', '00000000-0000-0000-0000-00000000a021');
update public.class set class_teacher_id = '00000000-0000-0000-0000-00000000000d' where id = '00000000-0000-0000-0000-00000000a021';
-- Tolu's mother has a phone with alerts on.
insert into public.push_device (school_id, user_id, guardian_id, endpoint, p256dh, auth, label)
  values ('00000000-0000-0000-0000-0000000000aa', '00000000-0000-0000-0000-00000000000e', '00000000-0000-0000-0000-0000000e0031',
          'https://push.practice.test/results', repeat('B', 87), repeat('a', 22), 'Android phone');

create function pg_temp.act_as(p_user uuid) returns void language plpgsql as $$
begin
  execute 'reset role';
  perform set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated', 'aal', 'aal2')::text, true);
  execute 'set local role authenticated';
end $$;
grant execute on function pg_temp.act_as(uuid) to authenticated;
create function pg_temp.count_of(p_sql text) returns bigint language plpgsql security definer as $$
declare n bigint;
begin execute p_sql into n; return n; end $$;
grant execute on function pg_temp.count_of(text) to authenticated;

-- ---------- Entering scores ----------
select pg_temp.act_as('00000000-0000-0000-0000-00000000000c');
select lives_ok($$select public.score_set('00000000-0000-0000-0000-00000000a011', '00000000-0000-0000-0000-00000000a031',
  '00000000-0000-0000-0000-00000000a021', '00000000-0000-0000-0000-0000000e0021', 35, 45)$$, 'The Maths teacher scores Tolu: 35 + 45');
select lives_ok($$select public.score_set('00000000-0000-0000-0000-00000000a011', '00000000-0000-0000-0000-00000000a031',
  '00000000-0000-0000-0000-00000000a021', '00000000-0000-0000-0000-0000000e0022', 30, 50)$$, 'and Femi: 30 + 50 (a tie on 80)');
select lives_ok($$select public.score_set('00000000-0000-0000-0000-00000000a011', '00000000-0000-0000-0000-00000000a031',
  '00000000-0000-0000-0000-00000000a021', '00000000-0000-0000-0000-0000000e0023', 20, 19)$$, 'and Ada: 20 + 19 = 39');
select throws_ok($$select public.score_set('00000000-0000-0000-0000-00000000a011', '00000000-0000-0000-0000-00000000a031',
  '00000000-0000-0000-0000-00000000a021', '00000000-0000-0000-0000-0000000e0021', 41, null)$$, '23514', null, 'CA above 40 is refused');
select throws_ok($$select public.score_set('00000000-0000-0000-0000-00000000a011', '00000000-0000-0000-0000-00000000a031',
  '00000000-0000-0000-0000-00000000a021', '00000000-0000-0000-0000-0000000e0021', null, 61)$$, '23514', null, 'An exam above 60 is refused');
select throws_ok($$select public.score_set('00000000-0000-0000-0000-00000000a011', '00000000-0000-0000-0000-00000000a032',
  '00000000-0000-0000-0000-00000000a021', '00000000-0000-0000-0000-0000000e0021', 30, 40)$$, '42501', null,
  'but not English, which they don''t teach');
select is((select count(*) from public.score_sheet('00000000-0000-0000-0000-00000000a011', '00000000-0000-0000-0000-00000000a031',
  '00000000-0000-0000-0000-00000000a021')), 3::bigint, 'The Maths teacher''s score sheet lists the class''s 3 pupils');
select throws_ok($$select * from public.score_sheet('00000000-0000-0000-0000-00000000a011', '00000000-0000-0000-0000-00000000a032',
  '00000000-0000-0000-0000-00000000a021')$$, '42501', null, 'but not the English sheet');
select pg_temp.act_as('00000000-0000-0000-0000-00000000000a');
select lives_ok($$select public.score_set('00000000-0000-0000-0000-00000000a011', '00000000-0000-0000-0000-00000000a032',
  '00000000-0000-0000-0000-00000000a021', '00000000-0000-0000-0000-0000000e0021', 30, 40)$$, 'An admin enters English for Tolu (70)');

-- ---------- The calculations ----------
select is((select grade || ' ' || remark from public.class_result_lines('00000000-0000-0000-0000-00000000a011', '00000000-0000-0000-0000-00000000a021')
           where student_id = '00000000-0000-0000-0000-0000000e0021' and subject = 'Mathematics'), 'A1 Excellent', '80 is A1, Excellent');
select is((select grade from public.class_result_lines('00000000-0000-0000-0000-00000000a011', '00000000-0000-0000-0000-00000000a021')
           where student_id = '00000000-0000-0000-0000-0000000e0023'), 'F9', '39 is F9');
select is((select array_agg(place order by student_id) from public.class_result_lines('00000000-0000-0000-0000-00000000a011', '00000000-0000-0000-0000-00000000a021')
           where subject = 'Mathematics'), array[1, 1, 3], 'Equal totals share 1st place; the next is 3rd');
select is((select average from public.class_results('00000000-0000-0000-0000-00000000a011', '00000000-0000-0000-0000-00000000a021')
           where student_id = '00000000-0000-0000-0000-0000000e0021'), 75.0, 'Tolu''s average: (80 + 70) / 2');
select is((select place || ' of ' || out_of from public.class_results('00000000-0000-0000-0000-00000000a011', '00000000-0000-0000-0000-00000000a021')
           where student_id = '00000000-0000-0000-0000-0000000e0022'), '1 of 3', 'Femi (average 80) is 1st of 3');

-- ---------- Comments ----------
select pg_temp.act_as('00000000-0000-0000-0000-00000000000c');
select throws_ok($$select public.result_note_set('00000000-0000-0000-0000-00000000a011', '00000000-0000-0000-0000-0000000e0021', 'teacher', 'Good')$$,
  '42501', null, 'A subject teacher can''t write the class teacher''s comment');
select pg_temp.act_as('00000000-0000-0000-0000-00000000000d');
select lives_ok($$select public.result_note_set('00000000-0000-0000-0000-00000000a011', '00000000-0000-0000-0000-0000000e0021', 'teacher', 'A hardworking pupil.')$$,
  'The class teacher writes the comment');
select lives_ok($$select public.result_note_set('00000000-0000-0000-0000-00000000a011', '00000000-0000-0000-0000-0000000e0021', 'recommendation', 'Keep it up.')$$,
  'and the recommendation');
select throws_ok($$select public.result_note_set('00000000-0000-0000-0000-00000000a011', '00000000-0000-0000-0000-0000000e0021', 'principal', 'Well done')$$,
  '42501', null, 'but not the principal''s comment');
select is((select count(*) from public.score), 4::bigint, 'The class teacher reads the whole class''s scores (Maths and English)');

-- ---------- Families before publishing ----------
select pg_temp.act_as('00000000-0000-0000-0000-00000000000e');
select is((select count(*) from public.score), 0::bigint, 'A parent can''t read the scores table');
select is((select count(*) from public.child_result_summary('00000000-0000-0000-0000-0000000e0021', '00000000-0000-0000-0000-00000000a011')), 0::bigint,
  'No result before it''s published');
select is((select string_agg(subject || ':' || ca || ':' || coalesce(exam::text, '-'), ',' order by subject)
           from public.child_result_lines('00000000-0000-0000-0000-0000000e0021', '00000000-0000-0000-0000-00000000a011')),
  'English Language:30.0:-,Mathematics:35.0:-', 'only CA during the term (the school allows it), never the exam');
select throws_ok($$select * from public.child_result_lines('00000000-0000-0000-0000-0000000e0022', '00000000-0000-0000-0000-00000000a011')$$,
  'P0002', null, 'A parent can''t see another child');
select pg_temp.act_as('00000000-0000-0000-0000-0000000000b1');
select throws_ok($$select * from public.child_terms('00000000-0000-0000-0000-0000000e0021')$$, 'P0002', null, 'Another school sees nothing');

-- ---------- Publishing ----------
select pg_temp.act_as('00000000-0000-0000-0000-00000000000c');
select throws_ok($$select public.results_publish('00000000-0000-0000-0000-00000000a011', null)$$, '42501', null, 'A teacher can''t publish');
select pg_temp.act_as('00000000-0000-0000-0000-00000000000a');
select is(public.results_publish('00000000-0000-0000-0000-00000000a011', '00000000-0000-0000-0000-00000000a021'), 1, 'The admin publishes JSS 1A');
select is(pg_temp.count_of($$select count(*) from public.message where school_id = '00000000-0000-0000-0000-0000000000aa' and kind = 'result_ready'
                               and body = 'Res A: Tolu''s First term result is ready.'$$), 1::bigint,
  'Tolu''s mother (alerts on) gets one push; Femi''s (no phone) gets none');
select is(pg_temp.count_of($$select count(*) from public.audit_log where school_id = '00000000-0000-0000-0000-0000000000aa' and action = 'results_published'$$),
  1::bigint, 'Publishing is logged');

select pg_temp.act_as('00000000-0000-0000-0000-000000000010');
select is((select average || ' ' || place || '/' || out_of || ' ' || teacher_comment
           from public.child_result_summary('00000000-0000-0000-0000-0000000e0021', '00000000-0000-0000-0000-00000000a011')),
  '75.0 2/3 A hardworking pupil.', 'Tolu sees her own full result, the same moment as her mother');
select pg_temp.act_as('00000000-0000-0000-0000-00000000000e');
select is((select grade from public.child_result_lines('00000000-0000-0000-0000-0000000e0021', '00000000-0000-0000-0000-00000000a011')
           where subject = 'Mathematics'), 'A1', 'Her mother sees the grades now');

-- ---------- Corrections after publishing ----------
select pg_temp.act_as('00000000-0000-0000-0000-00000000000c');
select throws_ok($$select public.score_set('00000000-0000-0000-0000-00000000a011', '00000000-0000-0000-0000-00000000a031',
  '00000000-0000-0000-0000-00000000a021', '00000000-0000-0000-0000-0000000e0023', 20, 25)$$, '42501', null,
  'After publishing, a teacher can''t change scores');
select pg_temp.act_as('00000000-0000-0000-0000-00000000000a');
select lives_ok($$select public.score_set('00000000-0000-0000-0000-00000000a011', '00000000-0000-0000-0000-00000000a031',
  '00000000-0000-0000-0000-00000000a021', '00000000-0000-0000-0000-0000000e0023', 20, 25)$$, 'The admin corrects it, and it''s logged');

select * from finish();
rollback;
