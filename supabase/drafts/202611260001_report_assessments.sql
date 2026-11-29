-- DRAFT ONLY: NOT in migrations/. Do not apply without separate approval.
-- Requires existing 202611230001_daily_records.sql and Supabase roles.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '60s';

-- Additive composite identity required for owner/date-consistent foreign keys.
alter table public.daily_records add constraint daily_records_analysis_identity
  unique (record_id, user_id, record_date);

create table public.assessment_rule_sets (
  rule_set_version text primary key,
  formula_version text not null,
  risk_policy_version text not null,
  definition jsonb not null check (jsonb_typeof(definition) = 'object'),
  created_at timestamptz not null default clock_timestamp(),
  unique (formula_version, risk_policy_version)
);
insert into public.assessment_rule_sets values (
  'nose-score-v1/environment-risk-v1', 'nose-score-v1', 'environment-risk-v1',
  '{"weights":{"nasalCongestion":6,"sneezing":4,"runnyNose":5,"nasalDryness":3,"environmentalRisk":2},"pm25":{"unit":"μg/m³","upperInclusive":[15,25,35,55,75],"levels":[0,1,2,3,4,5]},"mode":"PM25_ONLY","humidityIncluded":false,"conditionLowerBounds":[0,35,70],"source":"NoseFree project rule; not medical or official AQI"}'::jsonb,
  clock_timestamp()
);

create table public.environment_snapshots (
  snapshot_id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  record_id uuid not null,
  record_date date not null,
  source text not null check (source = 'OPEN_METEO_MODEL'),
  region_id text not null check (length(region_id) > 0),
  region_name text not null check (length(region_name) > 0),
  latitude numeric not null check (latitude between -90 and 90),
  longitude numeric not null check (longitude between -180 and 180),
  pm25 numeric not null check (pm25 >= 0 and pm25::text not in ('NaN','Infinity','-Infinity')),
  pm10 numeric check (pm10 >= 0 and pm10::text not in ('NaN','Infinity','-Infinity')),
  pm_unit text not null default 'μg/m³' check (pm_unit = 'μg/m³'),
  outdoor_humidity numeric check (outdoor_humidity between 0 and 100),
  humidity_unit text not null default '%' check (humidity_unit = '%'),
  temperature_c numeric check (temperature_c between -100 and 70),
  air_valid_at timestamptz not null,
  weather_valid_at timestamptz,
  fetched_at timestamptz not null,
  created_at timestamptz not null default clock_timestamp(),
  provenance jsonb not null default '{}'::jsonb check (jsonb_typeof(provenance) = 'object'),
  foreign key (record_id,user_id,record_date)
    references public.daily_records(record_id,user_id,record_date) on delete cascade,
  unique (snapshot_id,user_id,record_id,record_date),
  check ((air_valid_at at time zone 'Asia/Seoul')::date = record_date),
  check ((fetched_at at time zone 'Asia/Seoul')::date = record_date),
  check ((created_at at time zone 'Asia/Seoul')::date = record_date),
  check (fetched_at >= air_valid_at and fetched_at - air_valid_at <= interval '3 hours'),
  check (created_at >= fetched_at and created_at - air_valid_at <= interval '3 hours'),
  check ((outdoor_humidity is null and temperature_c is null) or weather_valid_at is not null)
);

create function public.daily_record_content_draft(r public.daily_records) returns jsonb
language sql immutable set search_path = '' as $$
  select jsonb_build_object('record_date',r.record_date,'nasal_congestion',r.nasal_congestion,
    'sneezing',r.sneezing,'runny_nose',r.runny_nose,'nasal_dryness',r.nasal_dryness,
    'sleep_hours',r.sleep_hours,'went_outside',r.went_outside,
    'took_medication',r.took_medication,'gargle_count',r.gargle_count);
$$;

create table public.nose_assessments (
  assessment_id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  record_id uuid not null,
  record_date date not null,
  record_updated_at timestamptz not null,
  record_content jsonb not null default '{}'::jsonb check (jsonb_typeof(record_content)='object'),
  snapshot_id uuid not null,
  rule_set_version text not null references public.assessment_rule_sets(rule_set_version),
  calculation_mode text not null check (calculation_mode in ('LIVE','HISTORICAL_RECALCULATION')),
  nasal_congestion numeric not null check (nasal_congestion between 0 and 5 and nasal_congestion = trunc(nasal_congestion)),
  sneezing numeric not null check (sneezing between 0 and 5 and sneezing = trunc(sneezing)),
  runny_nose numeric not null check (runny_nose between 0 and 5 and runny_nose = trunc(runny_nose)),
  nasal_dryness numeric not null check (nasal_dryness between 0 and 5 and nasal_dryness = trunc(nasal_dryness)),
  environmental_risk numeric not null check (environmental_risk between 0 and 5 and environmental_risk = trunc(environmental_risk)),
  congestion_points numeric not null check (congestion_points >= 0),
  sneezing_points numeric not null check (sneezing_points >= 0),
  runny_nose_points numeric not null check (runny_nose_points >= 0),
  dryness_points numeric not null check (dryness_points >= 0),
  environment_points numeric not null check (environment_points >= 0),
  score numeric not null check (score between 0 and 100 and score=trunc(score)),
  condition text not null check (condition in ('GOOD','CAUTION','HIGH')),
  calculated_at timestamptz not null default clock_timestamp(),
  foreign key (snapshot_id,user_id,record_id,record_date)
    references public.environment_snapshots(snapshot_id,user_id,record_id,record_date) on delete cascade,
  unique (record_id,record_updated_at,record_content,snapshot_id,rule_set_version)
);

create function public.stamp_environment_snapshot_draft() returns trigger
language plpgsql set search_path = '' as $$
begin new.created_at=clock_timestamp(); return new; end;
$$;
create trigger snapshot_capture_time before insert on public.environment_snapshots
for each row execute function public.stamp_environment_snapshot_draft();

-- Trusted writer only. FOR SHARE requires UPDATE privilege on the parent.
-- A narrowly scoped definer trigger performs the lock without granting UPDATE.
-- No direct EXECUTE grants; fixed empty search_path and qualified objects only.
create function public.validate_nose_assessment_draft() returns trigger
language plpgsql security definer set search_path = '' as $$
declare r public.daily_records%rowtype; e public.environment_snapshots%rowtype;
  definition jsonb; upper_bounds jsonb; levels jsonb; i integer;
begin
  if new.rule_set_version <> 'nose-score-v1/environment-risk-v1' then
    raise exception 'Unsupported rule set' using errcode = '23514';
  end if;
  select * into r from public.daily_records where record_id=new.record_id for share;
  if not found or r.user_id<>new.user_id or r.record_date<>new.record_date
    or r.updated_at<>new.record_updated_at
    or r.nasal_congestion<>new.nasal_congestion or r.sneezing<>new.sneezing
    or r.runny_nose<>new.runny_nose or r.nasal_dryness<>new.nasal_dryness then
    raise exception 'Record identity, revision or symptoms mismatch' using errcode = '23514';
  end if;
  new.record_content=public.daily_record_content_draft(r);
  select * into e from public.environment_snapshots where snapshot_id=new.snapshot_id;
  if not found or e.user_id<>new.user_id or e.record_id<>new.record_id or e.record_date<>new.record_date then
    raise exception 'Snapshot identity mismatch' using errcode = '23514';
  end if;
  new.calculated_at = clock_timestamp();
  if new.calculated_at < e.created_at then raise exception 'Future snapshot' using errcode='23514'; end if;
  if new.calculation_mode='LIVE' and
    ((new.calculated_at at time zone 'Asia/Seoul')::date<>new.record_date
    or new.calculated_at-e.air_valid_at>interval '3 hours') then
    raise exception 'Live environment is not current' using errcode='23514';
  end if;
  select rs.definition into definition from public.assessment_rule_sets rs
    where rs.rule_set_version=new.rule_set_version;
  if definition is null or definition->>'mode'<>'PM25_ONLY' then
    raise exception 'Unsupported policy definition' using errcode='23514';
  end if;
  upper_bounds=definition#>'{pm25,upperInclusive}'; levels=definition#>'{pm25,levels}';
  new.environmental_risk=(levels->>(jsonb_array_length(levels)-1))::numeric;
  for i in 0..jsonb_array_length(upper_bounds)-1 loop
    if e.pm25<=(upper_bounds->>i)::numeric then
      new.environmental_risk=(levels->>i)::numeric; exit;
    end if;
  end loop;
  new.congestion_points=new.nasal_congestion*(definition#>>'{weights,nasalCongestion}')::numeric;
  new.sneezing_points=new.sneezing*(definition#>>'{weights,sneezing}')::numeric;
  new.runny_nose_points=new.runny_nose*(definition#>>'{weights,runnyNose}')::numeric;
  new.dryness_points=new.nasal_dryness*(definition#>>'{weights,nasalDryness}')::numeric;
  new.environment_points=new.environmental_risk*(definition#>>'{weights,environmentalRisk}')::numeric;
  new.score=new.congestion_points+new.sneezing_points+new.runny_nose_points+new.dryness_points+new.environment_points;
  new.condition=case when new.score<(definition#>>'{conditionLowerBounds,1}')::numeric then 'GOOD'
    when new.score<(definition#>>'{conditionLowerBounds,2}')::numeric then 'CAUTION' else 'HIGH' end;
  return new;
end;
$$;
create trigger nose_assessment_validate before insert on public.nose_assessments
for each row execute function public.validate_nose_assessment_draft();

create function public.reject_analysis_update_draft() returns trigger
language plpgsql set search_path = '' as $$
begin raise exception 'Analysis history is immutable' using errcode='23514'; end;
$$;
create trigger snapshot_immutable before update on public.environment_snapshots
for each row execute function public.reject_analysis_update_draft();
create trigger assessment_immutable before update on public.nose_assessments
for each row execute function public.reject_analysis_update_draft();
create trigger rules_immutable before update on public.assessment_rule_sets
for each row execute function public.reject_analysis_update_draft();

alter table public.environment_snapshots enable row level security;
alter table public.nose_assessments enable row level security;
alter table public.assessment_rule_sets enable row level security;
create policy snapshots_select_own on public.environment_snapshots for select to authenticated
using ((select auth.uid())=user_id);
create policy assessments_select_own on public.nose_assessments for select to authenticated
using ((select auth.uid())=user_id);
create policy rules_select_authenticated on public.assessment_rule_sets for select to authenticated using (true);
revoke all on public.environment_snapshots,public.nose_assessments,public.assessment_rule_sets from public,anon,authenticated,service_role;
grant select on public.environment_snapshots,public.nose_assessments,public.assessment_rule_sets to authenticated;
-- PROPOSED existing-table permission change: remote preflight found this absent.
-- Required by the trusted invoker trigger; no anon/authenticated privilege change.
grant select on public.daily_records to service_role;
grant select on public.environment_snapshots,public.nose_assessments,public.assessment_rule_sets to service_role;
grant insert on public.environment_snapshots,public.nose_assessments to service_role;
revoke all on function public.validate_nose_assessment_draft(),public.reject_analysis_update_draft(),public.stamp_environment_snapshot_draft() from public,anon,authenticated,service_role;
revoke all on function public.daily_record_content_draft(public.daily_records) from public,anon,authenticated,service_role;
grant execute on function public.daily_record_content_draft(public.daily_records) to authenticated,service_role;

create index assessments_owner_date on public.nose_assessments(user_id,record_date desc,rule_set_version,calculated_at desc,assessment_id desc);
create index assessments_snapshot on public.nose_assessments(snapshot_id);
create index snapshots_record on public.environment_snapshots(record_id,created_at desc);

-- No daily_records mutation trigger. Every reader sees invalidation immediately.
create view public.assessment_history with (security_invoker=true) as
select a.*, (r.updated_at=a.record_updated_at and public.daily_record_content_draft(r)=a.record_content) as is_current_revision,
  case when r.updated_at<>a.record_updated_at or public.daily_record_content_draft(r)<>a.record_content then 'DAILY_RECORD_CHANGED' end as invalid_reason
from public.nose_assessments a join public.daily_records r
on (r.record_id,r.user_id,r.record_date)=(a.record_id,a.user_id,a.record_date);

-- Proposed canonical rule: latest assessment per owner/day/rule set.
-- Report MUST select one rule_set_version; do not mix policy versions in averages.
create view public.current_daily_assessments with (security_invoker=true) as
select distinct on (user_id,record_date,rule_set_version) *
from public.assessment_history where is_current_revision
order by user_id,record_date,rule_set_version,calculated_at desc,assessment_id desc;
revoke all on public.assessment_history,public.current_daily_assessments from public,anon,authenticated,service_role;
grant select on public.assessment_history,public.current_daily_assessments to authenticated,service_role;
commit;
