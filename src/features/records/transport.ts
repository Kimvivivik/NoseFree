import type { SupabaseClient } from '@supabase/supabase-js';
import type { DailyRecord, DailyRecordInput, FieldErrors } from '../../../supabase/functions/_shared/daily-record';

export class RecordApiError extends Error {
  status: number;
  fields: FieldErrors;
  constructor(message: string, status: number, fields: FieldErrors = {}) {
    super(message); this.status = status; this.fields = fields;
  }
}
export function createDailyRecordsApi(options: {
  client: Pick<SupabaseClient, 'auth'> | null;
  url: string | undefined;
  key: string | undefined;
  fetch?: typeof fetch;
  timeoutMs?: number;
}) {
async function request<T>(method: string, body?: DailyRecordInput, query = ''): Promise<T> {
  const client = options.client;
  if (!client) throw new RecordApiError('Supabase 연결 설정이 필요합니다.', 0);
  const { data, error } = await client.auth.getSession();
  const session = data.session;
  if (error || !session) throw new RecordApiError('로그인이 필요합니다.', 401);
  const expectedUser = session.user.id;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), options.timeoutMs ?? 20000);
  try {
    // No frontend .from(): all application record traffic passes through the Edge Function.
    const response = await (options.fetch ?? fetch)(`${options.url}/functions/v1/daily-records${query}`, {
      method, signal: controller.signal,
      headers: { apikey: options.key!, Authorization: `Bearer ${session.access_token}`, 'Content-Type': 'application/json' },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
    const payload = await response.json().catch(() => null);
    if (!response.ok) throw new RecordApiError(response.status === 401 ? '로그인 세션이 만료되었거나 유효하지 않습니다. 다시 로그인해 주세요.' : payload?.error?.message ?? '기록 요청을 처리하지 못했습니다.', response.status, payload?.error?.fields ?? {});
    const { data: current } = await client.auth.getSession();
    if (current.session?.user.id !== expectedUser) throw new RecordApiError('계정이 변경되어 요청을 취소했습니다.', 401);
    if (!payload || !('record' in payload || 'records' in payload)) throw new RecordApiError('서버 응답 형식을 확인해 주세요.', 502);
    return payload as T;
  } catch (error) {
    if (error instanceof RecordApiError) throw error;
    throw new RecordApiError('서버에 연결하지 못했거나 응답 시간이 초과되었습니다. 입력 내용은 유지됩니다.', 0);
  } finally { clearTimeout(timeout); }
}
return {
  async find(date: string) { return (await request<{ record: DailyRecord | null }>('GET', undefined, `?date=${encodeURIComponent(date)}`)).record; },
  async list(from: string, to: string) { return (await request<{ records: DailyRecord[] }>('GET', undefined, `?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`)).records; },
  async save(input: DailyRecordInput, existing: boolean) { return (await request<{ record: DailyRecord }>(existing ? 'PATCH' : 'PUT', input)).record; },
};

}
