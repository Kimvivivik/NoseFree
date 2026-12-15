-- Same-day model evidence, separate from editable Daily Records.
create table public.insight_environment (
  user_id uuid not null references auth.users(id) on delete cascade,
  record_date date not null,
  captured_at timestamptz not null,
  snapshot jsonb not null check (jsonb_typeof(snapshot) = 'object'),
  primary key (user_id, record_date),
  check ((captured_at at time zone 'Asia/Seoul')::date = record_date)
);
alter table public.insight_environment enable row level security;
revoke all on public.insight_environment from public, anon, authenticated, service_role;
grant select on public.insight_environment to authenticated;
grant select, insert on public.insight_environment to service_role;
create policy insight_environment_read_own on public.insight_environment
  for select to authenticated using ((select auth.uid()) = user_id);

-- Private counters only. A single locked daily row serializes the global budget.
create table public.insight_ai_quota (
  quota_date date primary key,
  calls integer not null check (calls between 1 and 30),
  users jsonb not null
);
alter table public.insight_ai_quota enable row level security;
revoke all on public.insight_ai_quota from public, anon, authenticated, service_role;

create function public.reserve_insight_ai(p_user_id uuid) returns boolean
language plpgsql security definer set search_path = ''
as $$
declare
  today date := (now() at time zone 'Asia/Seoul')::date;
  caller text := p_user_id::text;
begin
  if p_user_id is null then return false; end if;
  insert into public.insight_ai_quota as quota (quota_date, calls, users)
  values (today, 1, jsonb_build_object(caller, 1))
  on conflict (quota_date) do update set
    calls = quota.calls + 1,
    users = jsonb_set(quota.users, array[caller], to_jsonb(coalesce((quota.users->>caller)::integer, 0) + 1))
  where quota.calls < 30 and coalesce((quota.users->>caller)::integer, 0) < 3;
  return found;
end;
$$;
revoke all on function public.reserve_insight_ai(uuid) from public, anon, authenticated;
grant execute on function public.reserve_insight_ai(uuid) to service_role;
