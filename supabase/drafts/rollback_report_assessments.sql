-- DRAFT ROLLBACK ONLY. Separate approval required. No CASCADE / data deletion.
-- Baseline: service_role had NO SELECT on daily_records; recheck before use.
-- Abort if any captured user history exists. Export/forward-fix instead in that case.
begin;
set local lock_timeout='5s';
set local statement_timeout='60s';
do $$ begin
  if exists(select 1 from public.environment_snapshots) or exists(select 1 from public.nose_assessments) then
    raise exception 'Rollback refused: analysis history exists; preserve/export and review separately';
  end if;
end $$;
drop view public.current_daily_assessments;
drop view public.assessment_history;
drop table public.nose_assessments;
drop table public.environment_snapshots;
drop table public.assessment_rule_sets;
drop function public.validate_nose_assessment_draft();
drop function public.stamp_environment_snapshot_draft();
drop function public.reject_analysis_update_draft();
drop function public.daily_record_content_draft(public.daily_records);
alter table public.daily_records drop constraint daily_records_analysis_identity;
-- Restore ONLY the verified pre-migration baseline; never revoke unrelated grants.
revoke select on public.daily_records from service_role;
commit;
