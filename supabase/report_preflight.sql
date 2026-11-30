-- Catalogs only: no user records, DDL/DML or migration-history writes.
select jsonb_build_object(
  'supports_security_invoker_views', current_setting('server_version_num')::integer >= 150000,
  'planned_relation_collisions', coalesce((select jsonb_agg(c.relname order by c.relname)
    from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='public'
    and c.relname like any(array['assessment_rule_sets%','environment_snapshots%','nose_assessments%',
      'assessment_history','current_daily_assessments','daily_records_analysis_identity',
      'assessments_owner_date','assessments_snapshot','snapshots_record'])), '[]'::jsonb),
  'planned_function_collisions', coalesce((select jsonb_agg(p.oid::regprocedure::text order by p.proname)
    from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public'
    and p.proname=any(array['daily_record_content_draft','stamp_environment_snapshot_draft',
      'validate_nose_assessment_draft','reject_analysis_update_draft'])), '[]'::jsonb),
  'daily_constraints', coalesce((select jsonb_agg(jsonb_build_object('name',conname,'definition',pg_get_constraintdef(oid)))
    from pg_constraint where conrelid=to_regclass('public.daily_records')), '[]'::jsonb),
  'daily_indexes', coalesce((select jsonb_agg(jsonb_build_object('name',indexname,'definition',indexdef))
    from pg_indexes where schemaname='public' and tablename='daily_records'), '[]'::jsonb),
  'daily_triggers', coalesce((select jsonb_agg(jsonb_build_object('name',tgname,'definition',pg_get_triggerdef(oid)))
    from pg_trigger where tgrelid=to_regclass('public.daily_records') and not tgisinternal), '[]'::jsonb),
  'daily_policies', coalesce((select jsonb_agg(jsonb_build_object('name',policyname,'cmd',cmd,'using',qual,'check',with_check))
    from pg_policies where schemaname='public' and tablename='daily_records'), '[]'::jsonb),
  'service_role', (select jsonb_build_object('exists',true,'bypass_rls',rolbypassrls,
    'can_select_daily',has_table_privilege('service_role','public.daily_records','SELECT'),
    'has_any_select_column',has_any_column_privilege('service_role','public.daily_records','SELECT'),
    'can_update_daily',has_table_privilege('service_role','public.daily_records','UPDATE'),
    'has_any_update_column',has_any_column_privilege('service_role','public.daily_records','UPDATE')) from pg_roles where rolname='service_role'),
  'daily_estimated_rows', (select reltuples::bigint from pg_class where oid=to_regclass('public.daily_records')),
  'daily_total_bytes', pg_total_relation_size('public.daily_records'),
  'default_acl_count', (select count(*) from pg_default_acl)
) as report_preflight;
