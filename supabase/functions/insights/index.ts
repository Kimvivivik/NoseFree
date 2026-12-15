import { createClient } from '@supabase/supabase-js';
import { createInsightsHandler, InsightsError } from './handler.ts';
import { fromDatabase, type RecordRow } from '../_shared/daily-record.ts';
import { readServerConfig } from '../_shared/server-config.ts';
import { fetchEnvironment } from '../../../src/features/environment/service.ts';
import type { EnvironmentSnapshot } from '../../../src/features/environment/types.ts';

Deno.serve(createInsightsHandler({
  now: () => new Date(),
  fetchEnvironment,
  ai: {
    enabled: Deno.env.get('INSIGHTS_AI_ENABLED') === 'true',
    key: Deno.env.get('OPENAI_API_KEY'),
    model: Deno.env.get('INSIGHTS_AI_MODEL'),
  },
  async authorize(token) {
    const config = readServerConfig({
      url: Deno.env.get('SUPABASE_URL'), appKey: Deno.env.get('APP_SUPABASE_PUBLISHABLE_KEY'),
      publishableKeys: Deno.env.get('SUPABASE_PUBLISHABLE_KEYS'), anonKey: Deno.env.get('SUPABASE_ANON_KEY'),
    });
    if (!config) throw new InsightsError(503, '분석 서버 설정이 필요합니다.');
    const auth = { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false };
    const client = createClient(config.url, config.key, { auth, global: { headers: { Authorization: `Bearer ${token}` } } });
    const identity = await client.auth.getUser(token);
    if (!identity.data.user || identity.error) throw new InsightsError(401, '로그인 세션을 확인해 주세요.');
    const id = identity.data.user.id;
    // Elevated access is limited to inserting trusted evidence and reserving an AI call.
    const writer = () => {
      const key = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
      if (!key) throw new InsightsError(503, '분석 저장 설정이 필요합니다.');
      return createClient(config.url, key, { auth });
    };
    return {
      id,
      async list(from, to) {
        const { data, error } = await client.from('daily_records')
          .select('record_id,user_id,record_date,nasal_congestion,sneezing,runny_nose,nasal_dryness,sleep_hours,went_outside,took_medication,gargle_count,created_at,updated_at')
          .eq('user_id', id).gte('record_date', from).lte('record_date', to);
        if (error) throw error;
        return (data as RecordRow[]).map(fromDatabase);
      },
      async evidence(from, to) {
        const { data, error } = await client.from('insight_environment').select('record_date,snapshot')
          .eq('user_id', id).gte('record_date', from).lte('record_date', to);
        if (error) throw error;
        return new Map(data.map(row => [row.record_date as string, row.snapshot as EnvironmentSnapshot]));
      },
      async capture(date, sample) {
        const { error } = await writer().from('insight_environment').insert({
          user_id: id, record_date: date, captured_at: sample.fetchedAt, snapshot: sample,
        });
        if (error && error.code !== '23505') throw error;
      },
      async reserve() {
        const { data, error } = await writer().rpc('reserve_insight_ai', { p_user_id: id });
        return !error && data === true;
      },
    };
  },
}));
