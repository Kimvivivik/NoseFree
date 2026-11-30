-- FG-00 User = auth.users; FG-01 SymptomRecord/LifestyleRecord are one aggregate.
-- Additive migration: never drops existing application data.
create table public.daily_records (
  record_id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade default auth.uid(),
  record_date date not null check (record_date between date '1900-01-01' and date '9999-12-31'),
  -- Unscaled numeric + integer CHECK rejects fractional input instead of rounding on cast.
  nasal_congestion numeric not null check (nasal_congestion between 0 and 5 and nasal_congestion = trunc(nasal_congestion)),
  sneezing numeric not null check (sneezing between 0 and 5 and sneezing = trunc(sneezing)),
  runny_nose numeric not null check (runny_nose between 0 and 5 and runny_nose = trunc(runny_nose)),
  nasal_dryness numeric not null check (nasal_dryness between 0 and 5 and nasal_dryness = trunc(nasal_dryness)),
  sleep_hours numeric not null check (sleep_hours between 0 and 24 and sleep_hours = round(sleep_hours, 2)),
  went_outside boolean not null,
  took_medication boolean not null,
  gargle_count numeric check (gargle_count between 0 and 2147483647 and gargle_count = trunc(gargle_count)),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint daily_records_user_date_key unique (user_id, record_date)
);

create function public.touch_daily_record() returns trigger
language plpgsql set search_path = '' as $$
begin
  -- Immutable identity/date, including direct Data API writes.
  if new.record_id is distinct from old.record_id
    or new.user_id is distinct from old.user_id
    or new.record_date is distinct from old.record_date
    or new.created_at is distinct from old.created_at then
    raise exception 'Record identity cannot be changed' using errcode = '23514';
  end if;
  new.updated_at = clock_timestamp();
  return new;
end;
$$;
create trigger daily_record_updated before update on public.daily_records
for each row execute function public.touch_daily_record();

alter table public.daily_records enable row level security;
create policy daily_records_select_own on public.daily_records for select to authenticated
using ((select auth.uid()) = user_id);
create policy daily_records_insert_own on public.daily_records for insert to authenticated
with check ((select auth.uid()) = user_id);
create policy daily_records_update_own on public.daily_records for update to authenticated
using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

revoke all on public.daily_records from public, anon, authenticated;
grant select on public.daily_records to authenticated;
-- Do not allow clients to supply UUIDs or forge audit timestamps through the Data API.
grant insert (user_id, record_date, nasal_congestion, sneezing, runny_nose, nasal_dryness,
  sleep_hours, went_outside, took_medication, gargle_count) on public.daily_records to authenticated;
-- user_id/date appear in PostgREST UPSERT; the trigger prevents changing their values.
grant update (user_id, record_date, nasal_congestion, sneezing, runny_nose, nasal_dryness,
  sleep_hours, went_outside, took_medication, gargle_count) on public.daily_records to authenticated;
-- No DELETE grant/policy in this E2E slice. Secret/service-role is never used by the function.
revoke all on function public.touch_daily_record() from public;
