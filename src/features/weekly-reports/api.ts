import { supabase, supabasePublishableKey, supabaseUrl } from '../../lib/supabase';
import type { Insights, Period } from '../../../supabase/functions/_shared/insights';

type Explanation = { source: 'rules' | 'ai-assisted'; text: string };

async function request<T>(owner: string, query: URLSearchParams, method: 'GET' | 'POST', signal?: AbortSignal) {
  if (!supabase || !supabaseUrl || !supabasePublishableKey) throw new Error('Supabase 연결 설정이 필요합니다.');
  const client = supabase;
  const current = async () => (await client.auth.getSession()).data.session;
  const session = await current();
  if (!session || session.user.id !== owner) throw new Error('로그인이 필요합니다.');
  const response = await fetch(`${supabaseUrl}/functions/v1/insights?${query}`, {
    method, signal,
    headers: { apikey: supabasePublishableKey, Authorization: `Bearer ${session.access_token}` },
  });
  if ((await current())?.user.id !== owner) throw new Error('계정이 변경되었습니다.');
  const result = await response.json().catch(() => null);
  if (!response.ok || !result) throw new Error(result?.message ?? '분석을 불러오지 못했습니다.');
  return result as T;
}

export const insightsApi = {
  async load(owner: string, period: Period, signal: AbortSignal) {
    return (await request<{ report: Insights }>(owner, new URLSearchParams({ period: String(period) }), 'GET', signal)).report;
  },
  async capture(owner: string, region: string, signal: AbortSignal) {
    return (await request<{ report: Insights }>(owner, new URLSearchParams({ region }), 'POST', signal)).report;
  },
  async explain(owner: string, signal: AbortSignal) {
    return (await request<{ explanation: Explanation }>(owner, new URLSearchParams({ explain: '1' }), 'POST', signal)).explanation;
  },
};
