-- Apply before enabling shared planning and energy on this project. Older
-- clients can still write older rows, but cannot downgrade an upgraded row.
create or replace function public.launchpad_guard_planning_energy_v4()
returns trigger
language plpgsql
set search_path = pg_catalog
as $$
begin
  if tg_op = 'UPDATE' and old.snapshot -> 'syncFormat' = '4'::jsonb
     and new.snapshot -> 'syncFormat' is distinct from '4'::jsonb then
    raise exception 'This workspace needs an updated Levier client.' using errcode = '23514';
  end if;

  if new.snapshot -> 'syncFormat' = '4'::jsonb and (
    not (new.snapshot ? 'planning')
    or jsonb_typeof(new.snapshot -> 'planning') not in ('object', 'null')
    or not (new.snapshot ? 'energy')
    or jsonb_typeof(new.snapshot -> 'energy') is distinct from 'array'
  ) then
    raise exception 'Planning and energy fields are required in format 4.' using errcode = '23514';
  end if;
  return new;
end;
$$;
revoke all on function public.launchpad_guard_planning_energy_v4() from public, anon, authenticated;

drop trigger if exists launchpad_planning_energy_v4_guard on public.launchpad_workspaces;
create trigger launchpad_planning_energy_v4_guard
before insert or update on public.launchpad_workspaces
for each row execute function public.launchpad_guard_planning_energy_v4();

-- This is intentionally evaluated on the server for each connected project.
-- A successful answer requires the trigger to exist and be enabled for normal
-- writes on the actual workspace table, not just a client-side version flag.
create or replace function public.launchpad_planning_energy_v4_ready()
returns boolean
language sql
stable
security invoker
set search_path = pg_catalog
as $$
  select exists (
    select 1 from pg_catalog.pg_trigger t
    where t.tgrelid = pg_catalog.to_regclass('public.launchpad_workspaces')
      and t.tgname = 'launchpad_planning_energy_v4_guard'
      and t.tgfoid = pg_catalog.to_regprocedure('public.launchpad_guard_planning_energy_v4()')
      and not t.tgisinternal and t.tgenabled in ('O', 'A') and t.tgtype = 23
      and t.tgqual is null and pg_catalog.cardinality(t.tgattr) = 0
  );
$$;
revoke all on function public.launchpad_planning_energy_v4_ready() from public, anon;
grant execute on function public.launchpad_planning_energy_v4_ready() to authenticated;
