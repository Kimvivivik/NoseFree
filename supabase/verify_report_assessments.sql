-- Read-only post-approval verification. Catalogs + non-personal rule metadata only.
select jsonb_build_object(
  'all_tables_rls', (select count(*)=3 and bool_and(relrowsecurity) from pg_class
    where oid in (to_regclass('public.environment_snapshots'),to_regclass('public.nose_assessments'),to_regclass('public.assessment_rule_sets'))),
  'parent_identity_fk_target', exists(select 1 from pg_constraint where conrelid=to_regclass('public.daily_records') and conname='daily_records_analysis_identity' and contype='u'),
  'two_invoker_views', (select count(*)=2 and bool_and('security_invoker=true'=any(reloptions)) from pg_class
    where oid in (to_regclass('public.assessment_history'),to_regclass('public.current_daily_assessments'))),
  'three_select_only_policies', (select count(*)=3 and bool_and(cmd='SELECT') from pg_policies
    where schemaname='public' and tablename in ('environment_snapshots','nose_assessments','assessment_rule_sets')),
  'anonymous_no_read', (select bool_and(not coalesce(has_table_privilege('anon',to_regclass('public.'||name),'SELECT'),true))
    from unnest(array['environment_snapshots','nose_assessments','assessment_rule_sets','assessment_history','current_daily_assessments']) name),
  'authenticated_read_only', (select bool_and(coalesce(has_table_privilege('authenticated',to_regclass('public.'||name),'SELECT'),false)
    and not coalesce(has_table_privilege('authenticated',to_regclass('public.'||name),'INSERT,UPDATE,DELETE'),true))
    from unnest(array['environment_snapshots','nose_assessments','assessment_rule_sets']) name),
  'service_parent_select_without_update', has_table_privilege('service_role','public.daily_records','SELECT')
    and not has_any_column_privilege('service_role','public.daily_records','UPDATE'),
  'service_rules_read_only', has_table_privilege('service_role','public.assessment_rule_sets','SELECT')
    and not has_table_privilege('service_role','public.assessment_rule_sets','INSERT,UPDATE,DELETE'),
  'validator_definer_hardened', exists(select 1 from pg_proc where oid=to_regprocedure('public.validate_nose_assessment_draft()')
    and prosecdef and exists(select 1 from unnest(proconfig) cfg where cfg in ('search_path=""','search_path='))),
  'validator_not_directly_executable', not has_function_privilege('authenticated','public.validate_nose_assessment_draft()','EXECUTE')
    and not has_function_privilege('anon','public.validate_nose_assessment_draft()','EXECUTE')
    and not has_function_privilege('service_role','public.validate_nose_assessment_draft()','EXECUTE'),
  'snapshot_fk_index', to_regclass('public.assessments_snapshot') is not null,
  'five_analysis_triggers', (select count(*)=5 from pg_trigger where not tgisinternal
    and tgrelid in (to_regclass('public.environment_snapshots'),to_regclass('public.nose_assessments'),to_regclass('public.assessment_rule_sets'))),
  'stored_policy_v1', exists(select 1 from public.assessment_rule_sets
    where rule_set_version='nose-score-v1/environment-risk-v1'
      and formula_version='nose-score-v1' and risk_policy_version='environment-risk-v1'
      and definition#>'{pm25,upperInclusive}'='[15,25,35,55,75]'::jsonb
      and definition->>'mode'='PM25_ONLY' and definition->>'humidityIncluded'='false')
) as report_verification;
