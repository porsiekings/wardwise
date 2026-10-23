-- Guard tests for CLAUDE.md rule 2: "Every record belongs to a school."
-- They check every table in the public schema, so each new table is covered
-- automatically. Until Stage 1 adds tables, the first three pass because
-- there is nothing to check; the last three prove the guards really work.
begin;

create extension if not exists pgtap with schema extensions;

select plan(9);

-- Tables without a "school_id uuid not null" column.
create function pg_temp.tables_missing_school_id() returns text[]
language sql as $$
  select coalesce(array_agg(c.relname::text order by c.relname), '{}')
  from pg_class c
  join pg_namespace n on n.oid = c.relnamespace
  where n.nspname = 'public'
    and c.relkind in ('r', 'p')
    and not exists (
      select 1
      from pg_attribute a
      where a.attrelid = c.oid
        and a.attname = 'school_id'
        and a.atttypid = 'uuid'::regtype
        and a.attnotnull
        and not a.attisdropped
    );
$$;

-- Tables without row-level security switched on.
create function pg_temp.tables_without_rls() returns text[]
language sql as $$
  select coalesce(array_agg(c.relname::text order by c.relname), '{}')
  from pg_class c
  join pg_namespace n on n.oid = c.relnamespace
  where n.nspname = 'public'
    and c.relkind in ('r', 'p')
    and not c.relrowsecurity;
$$;

-- Tables with no access policy at all.
create function pg_temp.tables_without_policies() returns text[]
language sql as $$
  select coalesce(array_agg(c.relname::text order by c.relname), '{}')
  from pg_class c
  join pg_namespace n on n.oid = c.relnamespace
  where n.nspname = 'public'
    and c.relkind in ('r', 'p')
    and not exists (
      select 1 from pg_policies p
      where p.schemaname = 'public' and p.tablename = c.relname
    );
$$;

-- 1 to 3: the real database follows the rules.
select is(pg_temp.tables_missing_school_id(), '{}'::text[],
  'Every table has a school_id uuid not null column');
select is(pg_temp.tables_without_rls(), '{}'::text[],
  'Every table has row-level security switched on');
select is(pg_temp.tables_without_policies(), '{}'::text[],
  'Every table has at least one access policy');

-- 4 to 6: a deliberately bad table is caught by every guard.
create table public.guard_selftest_bad (id int);

select ok('guard_selftest_bad' = any(pg_temp.tables_missing_school_id()),
  'Guard catches a table with no school_id');
select ok('guard_selftest_bad' = any(pg_temp.tables_without_rls()),
  'Guard catches a table with row-level security off');
select ok('guard_selftest_bad' = any(pg_temp.tables_without_policies()),
  'Guard catches a table with no access policy');

-- 7 to 9: the platform area (above schools) stays locked away from the browser.
select ok(not has_schema_privilege('anon', 'platform', 'usage')
          and not has_schema_privilege('authenticated', 'platform', 'usage'),
  'Browser roles cannot enter the platform area');

select is(
  (select coalesce(array_agg(c.relname::text order by c.relname), '{}')
   from pg_class c join pg_namespace n on n.oid = c.relnamespace
   where n.nspname = 'platform' and c.relkind in ('r', 'p') and not c.relrowsecurity),
  '{}'::text[],
  'Every platform table has row-level security switched on');

select is(
  (select coalesce(array_agg(distinct c.relname::text), '{}')
   from pg_class c join pg_namespace n on n.oid = c.relnamespace
   cross join (values ('anon'), ('authenticated')) r(role)
   where n.nspname = 'platform' and c.relkind in ('r', 'p', 'v', 'm')
     and has_table_privilege(r.role, c.oid, 'select, insert, update, delete')),
  '{}'::text[],
  'Browser roles have no rights on any platform table');

select * from finish();

-- Undo everything above, including the bad table.
rollback;
