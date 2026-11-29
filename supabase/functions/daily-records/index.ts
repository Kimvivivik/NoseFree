import { createClient } from '@supabase/supabase-js';
import { createHandler, RequestError } from './handler.ts';
import { fromDatabase, toDatabase } from '../_shared/daily-record.ts';
import type { RecordRow } from '../_shared/daily-record.ts';
import { readServerConfig } from '../_shared/server-config.ts';

const columns = 'record_id,user_id,record_date,nasal_congestion,sneezing,runny_nose,nasal_dryness,sleep_hours,went_outside,took_medication,gargle_count,created_at,updated_at';

Deno.serve(createHandler({
  async authorize(token) {
    // No service_role/secret key is read; reject an accidental admin-key override.
    const config = readServerConfig({
      url: Deno.env.get('SUPABASE_URL'),
      appKey: Deno.env.get('APP_SUPABASE_PUBLISHABLE_KEY'),
      publishableKeys: Deno.env.get('SUPABASE_PUBLISHABLE_KEYS'),
      anonKey: Deno.env.get('SUPABASE_ANON_KEY'),
    });
    if (!config) throw new RequestError(503, 'NOT_CONFIGURED', '서버 설정을 확인해 주세요.');
    const client = createClient(config.url, config.key, {
      global: { headers: { Authorization: `Bearer ${token}` } },
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    });
    const { data, error } = await client.auth.getUser(token);
    if (error || !data.user) {
      if (error && (error.status === 0 || error.status === 429 || (error.status ?? 0) >= 500)) throw new RequestError(503, 'AUTH_UNAVAILABLE', '인증 서버에 연결할 수 없습니다.');
      throw new RequestError(401, 'UNAUTHORIZED', '로그인 세션을 확인해 주세요.');
    }
    const userId = data.user.id;
    function check(error: { code?: string } | null) {
      if (!error) return;
      if (error.code === '42501') throw new RequestError(403, 'FORBIDDEN', '접근 권한이 없습니다.');
      if (['23502', '23514', '22P02', '22003'].includes(error.code ?? '')) throw new RequestError(422, 'INVALID_RECORD', '기록 입력값을 확인해 주세요.');
      throw new RequestError(503, 'DATABASE_UNAVAILABLE', '기록을 처리하지 못했습니다. 입력을 유지한 채 다시 시도해 주세요.');
    }
    return {
      async find(date) {
        const { data, error } = await client.from('daily_records').select(columns).eq('user_id', userId).eq('record_date', date).maybeSingle();
        check(error);
        return data ? fromDatabase(data as RecordRow) : null;
      },
      async list(from, to) {
        const { data, error } = await client.from('daily_records').select(columns).eq('user_id', userId).gte('record_date', from).lte('record_date', to).order('record_date', { ascending: false }).limit(366);
        check(error);
        return (data ?? []).map(row => fromDatabase(row as RecordRow));
      },
      async save(input, updateOnly) {
        const row = toDatabase(input, userId);
        // Same-day PUT is an atomic UPSERT under UNIQUE(user_id, record_date).
        const query = updateOnly
          ? client.from('daily_records').update({ nasal_congestion: row.nasal_congestion, sneezing: row.sneezing, runny_nose: row.runny_nose, nasal_dryness: row.nasal_dryness, sleep_hours: row.sleep_hours, went_outside: row.went_outside, took_medication: row.took_medication, gargle_count: row.gargle_count }).eq('user_id', userId).eq('record_date', input.recordDate)
          : client.from('daily_records').upsert(row, { onConflict: 'user_id,record_date' });
        const { data, error } = await query.select(columns).maybeSingle();
        check(error);
        return data ? fromDatabase(data as RecordRow) : null;
      },
    };
  },
}));
