-- Post-apply verification: catalog/history SELECTs only, no record/account writes.
select jsonb_build_object(
  'table_exists', to_regclass('public.daily_records') is not null,
  'column_count', (select count(*) from information_schema.columns where table_schema='public' and table_name='daily_records'),
  'rls_enabled', (select relrowsecurity from pg_class where oid='public.daily_records'::regclass),
  'user_date_unique', exists (
    select 1 from pg_constraint where conrelid='public.daily_records'::regclass and contype='u'
      and convalidated and pg_get_constraintdef(oid)='UNIQUE (user_id, record_date)'
  ),
  'auth_user_fk_cascades', exists (
    select 1 from pg_constraint where conrelid='public.daily_records'::regclass and contype='f'
      and confrelid='auth.users'::regclass and confdeltype='c' and convalidated
      and conkey=array[(select attnum from pg_attribute where attrelid='public.daily_records'::regclass and attname='user_id')]
  ),
  'policy_count', (select count(*) from pg_policies where schemaname='public' and tablename='daily_records'),
  'authenticated_select', has_table_privilege('authenticated','public.daily_records','SELECT'),
  'anon_no_table_privileges', not has_table_privilege('anon','public.daily_records','SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER'),
  'authenticated_no_delete_or_admin', not has_table_privilege('authenticated','public.daily_records','DELETE,TRUNCATE,REFERENCES,TRIGGER'),
  'existing_operator_role_can_delete', has_table_privilege('postgres','public.daily_records','DELETE'),
  'existing_operator_role_can_pass_rls', (
    select r.rolbypassrls or (c.relowner=r.oid and not c.relforcerowsecurity)
    from pg_roles r join pg_class c on c.oid='public.daily_records'::regclass where r.rolname='postgres'
  ),
  'input_columns_writable', (
    select bool_and(has_column_privilege('authenticated','public.daily_records',col,'INSERT')
      and has_column_privilege('authenticated','public.daily_records',col,'UPDATE'))
    from unnest(array['user_id','record_date','nasal_congestion','sneezing','runny_nose','nasal_dryness','sleep_hours','went_outside','took_medication','gargle_count']) as col
  ),
  'identity_and_audit_columns_not_writable', (
    select bool_and(not has_column_privilege('authenticated','public.daily_records',col,'INSERT')
      and not has_column_privilege('authenticated','public.daily_records',col,'UPDATE'))
    from unnest(array['record_id','created_at','updated_at']) as col
  ),
  'update_trigger_enabled', exists (
    select 1 from pg_trigger where tgrelid='public.daily_records'::regclass and tgname='daily_record_updated'
      and tgenabled in ('O','A') and not tgisinternal and tgfoid='public.touch_daily_record()'::regprocedure
  ),
  'trigger_function_is_invoker', (select not prosecdef from pg_proc where oid='public.touch_daily_record()'::regprocedure),
  'constraint_indexes_valid', (
    select bool_and(i.indisvalid and i.indisready) from pg_constraint c join pg_index i on i.indexrelid=c.conindid
    where c.conrelid='public.daily_records'::regclass and c.contype in ('p','u')
  ),
  'migration_applied', exists (select 1 from supabase_migrations.schema_migrations where version='202611230001'),
  'applied_migration_count', (select count(*) from supabase_migrations.schema_migrations)
) as verification;
