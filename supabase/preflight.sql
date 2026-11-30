-- Read-only catalog inspection before migration approval.
-- Contains no record/user data queries, DDL, DML, or remote migration-history writes.
select jsonb_build_object(
  'public_relations', coalesce((
    select jsonb_agg(jsonb_build_object('name', c.relname, 'kind', c.relkind,
      'rls_enabled', c.relrowsecurity, 'rls_forced', c.relforcerowsecurity) order by c.relname)
    from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relkind in ('r', 'p', 'v', 'm')
  ), '[]'::jsonb),
  'daily_record_columns', coalesce((
    select jsonb_agg(jsonb_build_object('column', column_name, 'type', data_type,
      'nullable', is_nullable, 'default', column_default) order by ordinal_position)
    from information_schema.columns where table_schema = 'public' and table_name = 'daily_records'
  ), '[]'::jsonb),
  'daily_record_constraints', coalesce((
    select jsonb_agg(jsonb_build_object('name', c.conname, 'type', c.contype,
      'definition', pg_get_constraintdef(c.oid)) order by c.conname)
    from pg_constraint c where c.conrelid = to_regclass('public.daily_records')
  ), '[]'::jsonb),
  'daily_record_policies', coalesce((
    select jsonb_agg(jsonb_build_object('name', policyname, 'command', cmd,
      'roles', roles, 'using', qual, 'with_check', with_check) order by policyname)
    from pg_policies where schemaname = 'public' and tablename = 'daily_records'
  ), '[]'::jsonb),
  'daily_record_table_grants', coalesce((
    select jsonb_agg(jsonb_build_object('grantee', grantee, 'privilege', privilege_type) order by grantee, privilege_type)
    from information_schema.table_privileges where table_schema = 'public' and table_name = 'daily_records'
  ), '[]'::jsonb),
  'daily_record_column_grants', coalesce((
    select jsonb_agg(jsonb_build_object('grantee', grantee, 'column', column_name,
      'privilege', privilege_type) order by grantee, column_name, privilege_type)
    from information_schema.column_privileges where table_schema = 'public' and table_name = 'daily_records'
  ), '[]'::jsonb),
  'daily_record_triggers', coalesce((
    select jsonb_agg(jsonb_build_object('name', t.tgname, 'definition', pg_get_triggerdef(t.oid)) order by t.tgname)
    from pg_trigger t where t.tgrelid = to_regclass('public.daily_records') and not t.tgisinternal
  ), '[]'::jsonb),
  'touch_function_exists', exists (
    select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname = 'touch_daily_record'
  ),
  'migration_history_exists', to_regclass('supabase_migrations.schema_migrations') is not null
) as preflight;
