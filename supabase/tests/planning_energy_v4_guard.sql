-- Run after the migration in an isolated or staging project. All changes roll
-- back. This tests the actual trigger function against a temporary table and
-- checks that the capability function sees the real workspace trigger.
begin;

set local role authenticated;
do $$
begin
  if public.launchpad_planning_energy_v4_ready() is not true then
    raise exception 'Workspace format guard is not enabled for authenticated clients';
  end if;
end;
$$;
reset role;

create temporary table guard_probe (snapshot jsonb not null) on commit drop;
create trigger guard_probe_trigger before insert or update on pg_temp.guard_probe
for each row execute function public.launchpad_guard_planning_energy_v4();

do $$
declare
  blocked boolean;
begin
  blocked := false;
  begin
    insert into guard_probe values ('{"syncFormat":4,"planning":{}}'::jsonb);
  exception when check_violation then blocked := true;
  end;
  if not blocked then raise exception 'Incomplete format 4 insert was accepted'; end if;
  insert into guard_probe values ('{"syncFormat":2}'::jsonb);
  update guard_probe set snapshot = '{"syncFormat":3}'::jsonb;
  update guard_probe set snapshot = '{"syncFormat":4,"planning":{"version":1},"energy":[{"phase":"night","date":"2026-12-30","value":4}]}'::jsonb;

  blocked := false;
  begin
    update guard_probe set snapshot = '{"syncFormat":3}'::jsonb;
  exception when check_violation then blocked := true;
  end;
  if not blocked then raise exception 'Format 3 downgrade was accepted'; end if;

  blocked := false;
  begin
    update guard_probe set snapshot = '{"syncFormat":2}'::jsonb;
  exception when check_violation then blocked := true;
  end;
  if not blocked then raise exception 'Legacy downgrade was accepted'; end if;

  blocked := false;
  begin
    update guard_probe set snapshot = '{}'::jsonb;
  exception when check_violation then blocked := true;
  end;
  if not blocked then raise exception 'Omitted sync format was accepted'; end if;

  blocked := false;
  begin
    update guard_probe set snapshot = '{"syncFormat":4,"energy":[]}'::jsonb;
  exception when check_violation then blocked := true;
  end;
  if not blocked then raise exception 'Missing planning was accepted'; end if;

  blocked := false;
  begin
    update guard_probe set snapshot = '{"syncFormat":4,"planning":{}}'::jsonb;
  exception when check_violation then blocked := true;
  end;
  if not blocked then raise exception 'Missing energy was accepted'; end if;

  blocked := false;
  begin
    update guard_probe set snapshot = '{"syncFormat":4,"planning":{},"energy":null}'::jsonb;
  exception when check_violation then blocked := true;
  end;
  if not blocked then raise exception 'Invalid energy was accepted'; end if;

  blocked := false;
  begin
    update guard_probe set snapshot = '{"syncFormat":4,"planning":[],"energy":[]}'::jsonb;
  exception when check_violation then blocked := true;
  end;
  if not blocked then raise exception 'Invalid planning was accepted'; end if;

  if not exists (select from pg_temp.guard_probe where snapshot =
    '{"syncFormat":4,"planning":{"version":1},"energy":[{"phase":"night","date":"2026-12-30","value":4}]}'::jsonb) then
    raise exception 'Probe data changed during failed writes';
  end if;

  -- Explicit user resets remain valid and are distinguishable from omission.
  update guard_probe set snapshot = '{"syncFormat":4,"planning":null,"energy":[]}'::jsonb;
end;
$$;
rollback;
